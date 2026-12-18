import type { DeserializeContext, SerializeContext } from "@block-kit/core";
import { applyMarker } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import type { ReactLeafContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import { Facade } from "@block-kit/utils";
import type { ReactNode } from "react";

import { getStyleValue } from "../shared/utils/clipboard";
import { FONT_SIZE_KEY } from "./types";

export class FontSizePlugin extends EditorPlugin {
  public key = FONT_SIZE_KEY;
  public destroy(): void {}

  public setup(): void {
    const editor = this.editor;
    editor.command.register(FONT_SIZE_KEY, context => {
      const sel = editor.selection.get();
      sel && editor.perform.applyMarks(sel, { [FONT_SIZE_KEY]: context.value });
    });
  }

  public match(attrs: AttributeMap): boolean {
    return !!attrs[FONT_SIZE_KEY];
  }

  public serialize(context: SerializeContext): SerializeContext {
    const { op, html } = context;
    const size = op.attributes && op.attributes[FONT_SIZE_KEY];
    if (!size) return context;
    const span = document.createElement("span");
    span.style.fontSize = Facade.pixelate(size) as string;
    span.appendChild(html);
    context.html = span;
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { delta, html } = context;
    const size = getStyleValue(html, "font-size");
    if (!size) return context;
    // 将像素值还原为纯数字字符串, 与非像素写法保持一致
    const digit = Facade.digitize(size);
    applyMarker(delta, { [FONT_SIZE_KEY]: digit === null ? size : String(digit) });
    return context;
  }

  public renderLeaf(context: ReactLeafContext): ReactNode {
    const attrs = context.attributes || {};
    const size = attrs[FONT_SIZE_KEY];
    if (size) {
      context.style.fontSize = Facade.pixelate(size) as string;
    }
    return context.children;
  }
}
