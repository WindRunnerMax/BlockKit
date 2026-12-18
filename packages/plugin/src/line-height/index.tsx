import type { DeserializeContext, SerializeContext } from "@block-kit/core";
import { applyLineMarker, Priority } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import type { ReactLineContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import type { ReactNode } from "react";

import { ensureLineNode, getStyleValue, isLineContainer } from "../shared/utils/clipboard";
import { LINE_HEIGHT_KEY } from "./types";

/** 行高插件序列化优先级 */
const LINE_HEIGHT_SERIALIZE_PRIORITY = 201;

export class LineHeightPlugin extends EditorPlugin {
  public key = LINE_HEIGHT_KEY;
  public destroy(): void {}

  public setup(): void {
    const editor = this.editor;
    editor.command.register(LINE_HEIGHT_KEY, context => {
      const sel = editor.selection.get();
      sel && editor.perform.applyLineMarks(sel, { [LINE_HEIGHT_KEY]: context.value });
    });
  }

  public match(attrs: AttributeMap): boolean {
    return !!attrs[LINE_HEIGHT_KEY];
  }

  @Priority(LINE_HEIGHT_SERIALIZE_PRIORITY)
  public serialize(context: SerializeContext): SerializeContext {
    const { op } = context;
    const height = op.attributes && op.attributes[LINE_HEIGHT_KEY];
    if (!height) return context;
    const element = ensureLineNode(context, "div");
    element.style.lineHeight = height;
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { delta, html } = context;
    if (!isLineContainer(html)) return context;
    const height = getStyleValue(html, "line-height");
    if (!height) return context;
    applyLineMarker(delta, { [LINE_HEIGHT_KEY]: height });
    return context;
  }

  public renderLine(context: ReactLineContext): ReactNode {
    const attrs = context.attributes || {};
    const height = attrs[LINE_HEIGHT_KEY];
    context.style.lineHeight = height as typeof context.style.lineHeight;
    return context.children;
  }
}
