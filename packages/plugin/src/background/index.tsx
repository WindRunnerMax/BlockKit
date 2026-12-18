import type { DeserializeContext, SerializeContext } from "@block-kit/core";
import { applyMarker } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import type { ReactLeafContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import type { ReactNode } from "react";

import { getStyleValue } from "../shared/utils/clipboard";
import { BACKGROUND_KEY } from "./types";

export class BackgroundPlugin extends EditorPlugin {
  public key = BACKGROUND_KEY;
  public destroy(): void {}

  public setup(): void {
    const editor = this.editor;
    editor.command.register(BACKGROUND_KEY, context => {
      const sel = editor.selection.get();
      sel && editor.perform.applyMarks(sel, { [BACKGROUND_KEY]: context.value });
    });
  }

  public match(attrs: AttributeMap): boolean {
    return !!attrs[BACKGROUND_KEY];
  }

  public serialize(context: SerializeContext): SerializeContext {
    const { op, html } = context;
    const background = op.attributes && op.attributes[BACKGROUND_KEY];
    if (!background) return context;
    const span = document.createElement("span");
    span.style.backgroundColor = background;
    span.appendChild(html);
    context.html = span;
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { delta, html } = context;
    const background = getStyleValue(html, "background-color");
    if (!background) return context;
    applyMarker(delta, { [BACKGROUND_KEY]: background });
    return context;
  }

  public renderLeaf(context: ReactLeafContext): ReactNode {
    const attrs = context.attributes || {};
    const background = attrs[BACKGROUND_KEY];
    if (background) {
      context.style.backgroundColor = background;
    }
    return context.children;
  }
}
