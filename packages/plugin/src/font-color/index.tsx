import type { DeserializeContext, SerializeContext } from "@block-kit/core";
import { applyMarker } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import type { ReactLeafContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import type { ReactNode } from "react";

import { getStyleValue } from "../shared/utils/clipboard";
import { FONT_COLOR_KEY } from "./types";

export class FontColorPlugin extends EditorPlugin {
  public key = FONT_COLOR_KEY;
  public destroy(): void {}

  public setup(): void {
    const editor = this.editor;
    editor.command.register(FONT_COLOR_KEY, context => {
      const sel = editor.selection.get();
      sel && editor.perform.applyMarks(sel, { [FONT_COLOR_KEY]: context.value });
    });
  }

  public match(attrs: AttributeMap): boolean {
    return !!attrs[FONT_COLOR_KEY];
  }

  public serialize(context: SerializeContext): SerializeContext {
    const { op, html } = context;
    const color = op.attributes && op.attributes[FONT_COLOR_KEY];
    if (!color) return context;
    const span = document.createElement("span");
    span.style.color = color;
    span.appendChild(html);
    context.html = span;
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { delta, html } = context;
    const color = getStyleValue(html, "color");
    if (!color) return context;
    applyMarker(delta, { [FONT_COLOR_KEY]: color });
    return context;
  }

  public renderLeaf(context: ReactLeafContext): ReactNode {
    const attrs = context.attributes || {};
    const color = attrs[FONT_COLOR_KEY];
    if (color) {
      context.style.color = color;
    }
    return context.children;
  }
}
