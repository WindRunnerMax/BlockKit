import type { DeserializeContext, Editor, SerializeContext } from "@block-kit/core";
import { applyLineMarker, EDITOR_EVENT, Point, Priority, RawPoint } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import { Delta } from "@block-kit/delta";
import type { ReactLineContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import { Bind, KEY_CODE } from "@block-kit/utils";

import { ensureLineNode, getDataAttr, isLineContainer, toNumber } from "../shared/utils/clipboard";
import { isKeyCode } from "../shared/utils/is";
import type { IndentOptions } from "./types";
import { INDENT_LEVEL_KEY } from "./types";

/** 缩进插件序列化优先级 */
const INDENT_SERIALIZE_PRIORITY = 199;

export class IndentPlugin extends EditorPlugin {
  public key = INDENT_LEVEL_KEY;
  protected offset: number;

  constructor(protected editor: Editor, options?: IndentOptions) {
    super();
    // 保证优先级需要大于相关插件, 例如有序列表插件
    editor.event.on(EDITOR_EVENT.KEY_DOWN, this.onKeydown, 90);
    const config = options || {};
    this.offset = config.offset && config.offset > 0 ? config.offset : 25;
  }

  public destroy(): void {
    this.editor.event.off(EDITOR_EVENT.KEY_DOWN, this.onKeydown);
  }

  public match(attrs: AttributeMap): boolean {
    return !!attrs[INDENT_LEVEL_KEY];
  }

  @Priority(INDENT_SERIALIZE_PRIORITY)
  public serialize(context: SerializeContext): SerializeContext {
    const { op } = context;
    const level = toNumber((op.attributes && op.attributes[INDENT_LEVEL_KEY]) || null, 0);
    if (!level) return context;
    const element = ensureLineNode(context, "div");
    element.style.paddingLeft = `${level * this.offset}px`;
    element.setAttribute(`data-${INDENT_LEVEL_KEY}`, String(level));
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { delta, html } = context;
    if (!isLineContainer(html)) return context;
    // data 属性优先, 其次尝试从 padding-left 还原缩进层级
    const dataLevel = getDataAttr(html, INDENT_LEVEL_KEY);
    let level = dataLevel === null ? null : toNumber(dataLevel, 0);
    if (level === null) {
      const padding = toNumber(
        (html as HTMLElement).style.paddingLeft.replace("px", ""),
        NaN
      );
      level = Number.isNaN(padding) ? null : Math.round(padding / this.offset);
    }
    if (!level) return context;
    applyLineMarker(delta, { [INDENT_LEVEL_KEY]: String(level) });
    return context;
  }

  public renderLine(context: ReactLineContext): React.ReactNode {
    const attrs = context.attributes;
    const level = Number(attrs[INDENT_LEVEL_KEY]);
    if (!isNaN(level)) {
      context.style.paddingLeft = `${level * this.offset}px`;
    }

    return context.children;
  }

  @Bind
  protected onKeydown(event: KeyboardEvent): void {
    if (event.isComposing) return void 0;
    if (!isKeyCode(event, KEY_CODE.TAB)) return void 0;
    const sel = this.editor.selection.get();
    if (!sel) return void 0;
    const { start, end } = sel;
    const block = this.editor.state.block;
    const rawPoint = RawPoint.fromPoint(this.editor, Point.from(start.line, 0));
    if (!rawPoint) return void 0;
    const delta = new Delta();
    delta.retain(rawPoint.offset);
    for (let i = start.line; i <= end.line; i++) {
      const lineState = block.getLine(i);
      if (!lineState) break;
      delta.retain(lineState.length - 1);
      const attrs = lineState.attributes;
      const current = Number(attrs[INDENT_LEVEL_KEY]) || 0;
      const ins = event.shiftKey ? -1 : 1;
      // 限制缩进的最大值与最小值
      const next = Math.min(Math.max(0, current + ins), 15);
      delta.retain(1, {
        [INDENT_LEVEL_KEY]: next ? next.toString() : "",
      });
    }
    this.editor.state.apply(delta);
    event.preventDefault();
    event.stopPropagation();
  }
}
