import type { DeserializeContext, SerializeContext } from "@block-kit/core";
import { applyLineMarker, Priority } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import type { ReactLineContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import type { ReactNode } from "react";

import { ensureLineNode, getStyleValue, isLineContainer } from "../shared/utils/clipboard";
import { ALIGN_KEY } from "./types";

/** 对齐插件序列化优先级 */
const ALIGN_SERIALIZE_PRIORITY = 200;

export class AlignPlugin extends EditorPlugin {
  public key = ALIGN_KEY;
  public destroy(): void {}

  public setup(): void {
    const editor = this.editor;
    editor.command.register(ALIGN_KEY, context => {
      const sel = editor.selection.get();
      sel && editor.perform.applyLineMarks(sel, { [ALIGN_KEY]: context.value });
    });
  }

  public match(attrs: AttributeMap): boolean {
    return !!attrs[ALIGN_KEY];
  }

  @Priority(ALIGN_SERIALIZE_PRIORITY)
  public serialize(context: SerializeContext): SerializeContext {
    const { op } = context;
    const align = op.attributes && op.attributes[ALIGN_KEY];
    if (!align) return context;
    const element = ensureLineNode(context, "div");
    element.style.textAlign = align;
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { delta, html } = context;
    // 仅行容器级别读取对齐, 避免误读内联元素
    if (!isLineContainer(html)) return context;
    const align = getStyleValue(html, "text-align");
    // 仅对齐设置成非默认值时才写入行标记
    if (!align || align === "left" || align === "start") return context;
    applyLineMarker(delta, { [ALIGN_KEY]: align });
    return context;
  }

  public renderLine(context: ReactLineContext): ReactNode {
    const attrs = context.attributes || {};
    const align = attrs[ALIGN_KEY];
    context.style.textAlign = align as typeof context.style.textAlign;
    return context.children;
  }
}
