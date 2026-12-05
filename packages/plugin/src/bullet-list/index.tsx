import type {
  CMDPayload,
  CopyContext,
  DeserializeContext,
  Editor,
  SerializeContext,
} from "@block-kit/core";
import { EDITOR_EVENT, Point, Priority, RawPoint } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import { Delta } from "@block-kit/delta";
import type { ReactLineContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import type { EventContext } from "@block-kit/utils";
import { Bind, KEY_CODE, NIL } from "@block-kit/utils";
import type { ReactNode } from "react";

import { INDENT_LEVEL_KEY } from "../indent/types";
import {
  countListLevel,
  createLineNode,
  deserializeList,
  getElement,
  getMergeTags,
  mergeListLines,
  registerMergeTag,
  setDataAttr,
} from "../shared/utils/clipboard";
import { preventContextEvent } from "../shared/utils/dom";
import { isEmptyLine, isKeyCode } from "../shared/utils/is";
import { BULLET_LIST_KEY, BULLET_LIST_TYPE, LIST_TYPE_KEY } from "./types";
import { isBulletList } from "./utils/is";
import { BulletListView } from "./view/list";

/** 无序列表插件序列化优先级 */
const BULLET_LIST_SERIALIZE_PRIORITY = 240;

export class BulletListPlugin extends EditorPlugin {
  public key = BULLET_LIST_KEY;

  constructor(protected editor: Editor) {
    super();
    editor.command.register(this.key, this.onExec);
    editor.event.on(EDITOR_EVENT.KEY_DOWN, this.onKeyDown);
    // 懒注册本插件的列表类型与容器标签, 供剪贴板合并使用
    registerMergeTag(editor, BULLET_LIST_TYPE, "ul");
  }

  public destroy(): void {
    this.editor.event.off(EDITOR_EVENT.KEY_DOWN, this.onKeyDown);
  }

  public match(attrs: AttributeMap): boolean {
    return isBulletList(attrs);
  }

  public willSetToClipboard(context: CopyContext): CopyContext {
    // 合并已注册列表类型的相邻行(幂等, 多个列表插件重复调用时第二次短路)
    mergeListLines(context.html, getMergeTags(this.editor));
    return context;
  }

  @Priority(BULLET_LIST_SERIALIZE_PRIORITY)
  public serialize(context: SerializeContext): SerializeContext {
    const { op } = context;
    if (!op.attributes || !isBulletList(op.attributes)) return context;
    // 单行输出带 data-list 的行节点, 后续在 WILL_SET_CLIPBOARD 阶段合并为嵌套列表
    const element = createLineNode("div");
    element.appendChild(context.html);
    setDataAttr(element, "list", BULLET_LIST_TYPE);
    const level = Number(op.attributes[INDENT_LEVEL_KEY]) || 0;
    level && setDataAttr(element, INDENT_LEVEL_KEY, String(level));
    context.html = element;
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { html } = context;
    const element = getElement(html);
    if (!element) return context;
    // 仅在 ul 容器节点处整体解析, 避免子节点后序遍历产生的行错乱
    if (element.tagName.toLowerCase() !== "ul") return context;
    // 嵌套列表由最外层列表递归展开, 此处仅处理最外层, 防止重复解析
    const level = countListLevel(element);
    if (level !== 1) return context;
    const delta = new Delta();
    deserializeList(element, delta, 0, BULLET_LIST_TYPE, inline =>
      this.editor.clipboard.pasteModule.deserialize(this.wrapInline(inline))
    );
    context.delta = delta;
    return context;
  }

  /**
   * 将行内节点包裹为容器便于复用反序列化
   * - 使用非块级 span, 避免触发块级节点兜底补 EOL
   * - 直接移动节点(解析后 DOM 即丢弃, 无需克隆)
   * @param inline
   */
  protected wrapInline(inline: Node[]): Node {
    const container = document.createElement("span");
    inline.forEach(node => container.appendChild(node));
    return container;
  }

  public renderLine(context: ReactLineContext): ReactNode {
    const level = Number(context.attributes[INDENT_LEVEL_KEY]) || 0;
    // 这里需要注意, 必须要将 context.children 作为 React 的子元素
    // 否则, 在 React 的渲染过程中, 会出现奇怪的 Crash 问题
    return (
      <BulletListView level={level} editor={this.editor} context={context}>
        {context.children}
      </BulletListView>
    );
  }

  @Bind
  protected onExec(payload: CMDPayload) {
    const editor = this.editor;
    const sel = editor.selection.get() || payload.range;
    if (!sel) return void 0;
    const { start, end } = sel;
    // 先检查当前需要设置/解除列表状态
    const lines = editor.state.block.getLines().slice(start.line, end.line + 1);
    const isBullet = lines.every(line => isBulletList(line.attributes));
    // 计算需要操作的范围
    const rawPoint = RawPoint.fromPoint(this.editor, Point.from(start.line, 0));
    if (!rawPoint) return void 0;
    const block = this.editor.state.block;
    const delta = new Delta();
    delta.retain(rawPoint.offset);
    // 根据行的状态, 逐行设置列表状态
    for (let i = start.line; i <= end.line; i++) {
      const lineState = block.getLine(i);
      if (!lineState) break;
      delta.retain(lineState.length - 1);
      const attrs: AttributeMap = {
        [LIST_TYPE_KEY]: isBullet ? NIL : BULLET_LIST_TYPE,
      };
      if (!isBullet && lineState.attributes[INDENT_LEVEL_KEY]) {
        attrs[INDENT_LEVEL_KEY] = lineState.attributes[INDENT_LEVEL_KEY];
      }
      delta.retain(1, attrs);
    }
    this.editor.state.apply(delta, { autoCaret: false });
  }

  @Bind
  protected onKeyDown(event: KeyboardEvent, context: EventContext) {
    const sel = this.editor.selection.get();
    if (!sel || event.isComposing) return void 0;
    const block = this.editor.state.block;
    const startLine = block.getLine(sel.start.line);
    if (!startLine) return void 0;
    const prevLine = startLine.prev();
    const attrs = startLine.attributes;
    // 当前行是列表行, 且按下回车键, 且选区折叠, 且当前行是空行
    // => 处理列表的缩进等级
    if (
      isKeyCode(event, KEY_CODE.ENTER) &&
      isBulletList(attrs) &&
      sel.isCollapsed &&
      isEmptyLine(startLine)
    ) {
      const level = Number(attrs[INDENT_LEVEL_KEY]);
      const nextAttrs: AttributeMap = {};
      if (level > 0) {
        // 缩进等级大于 0, 则减少缩进等级
        const nextLevel = level - 1 > 0 ? String(level - 1) : NIL;
        nextAttrs[INDENT_LEVEL_KEY] = nextLevel;
      } else {
        // 否则, 取消列表状态
        nextAttrs[LIST_TYPE_KEY] = NIL;
      }
      const delta = new Delta().retain(startLine.start + startLine.length - 1).retain(1, nextAttrs);
      this.editor.state.apply(delta, { autoCaret: false });
      preventContextEvent(event, context);
      return void 0;
    }
    // 当前行是列表行, 且按下回车键, 且选区折叠, 且位于行首, 且上一行是列表行
    // => 继续列表格式, 避免默认的处理, 保持列表的连续性
    if (
      isKeyCode(event, KEY_CODE.ENTER) &&
      isBulletList(attrs) &&
      sel.isCollapsed &&
      sel.start.offset === 0 &&
      prevLine &&
      isBulletList(prevLine.attributes)
    ) {
      const nextAttrs = { ...prevLine.attributes };
      if (attrs[INDENT_LEVEL_KEY]) {
        // 缩进层级优先取当前行的缩进层级
        nextAttrs[INDENT_LEVEL_KEY] = attrs[INDENT_LEVEL_KEY];
      }
      const delta = new Delta().retain(startLine.start).insertEOL(nextAttrs);
      this.editor.state.apply(delta);
      preventContextEvent(event, context);
      return void 0;
    }
    // 当前行是列表行, 且按下回车键
    // => 在列表行内部插入换行符, 且携带列表状态
    if (isKeyCode(event, KEY_CODE.ENTER) && isBulletList(attrs) && sel.start.offset) {
      this.editor.perform.insertBreak(sel, attrs);
      preventContextEvent(event, context);
      return void 0;
    }
    // 当前行是列表行, 且折叠选区, 且在行首, 且按下退格键
    // => 将当前行的列表状态移除, 保留缩进的等级
    if (
      isKeyCode(event, KEY_CODE.BACKSPACE) &&
      sel.isCollapsed &&
      isBulletList(attrs) &&
      !sel.start.offset
    ) {
      const delta = new Delta()
        .retain(startLine.start + startLine.length - 1)
        .retain(1, { [LIST_TYPE_KEY]: NIL });
      this.editor.state.apply(delta, { autoCaret: false });
      preventContextEvent(event, context);
      return void 0;
    }
  }
}
