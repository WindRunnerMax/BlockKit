import "./styles/index.scss";

import type { DeserializeContext, SerializeContext } from "@block-kit/core";
import { applyLineMarker, Priority } from "@block-kit/core";
import type { AttributeMap } from "@block-kit/delta";
import type { ReactLineContext } from "@block-kit/react";
import { EditorPlugin } from "@block-kit/react";
import { isHTMLElement } from "@block-kit/utils";
import type { ReactNode } from "react";

import { replaceLineTag } from "../shared/utils/clipboard";
import { HEADING_KEY } from "./types";

/** 标题等级集合 */
const HEADING_TAGS = ["h1", "h2", "h3"];

/** 标题插件序列化优先级 */
const HEADING_SERIALIZE_PRIORITY = 220;

export class HeadingPlugin extends EditorPlugin {
  public key = HEADING_KEY;
  public destroy(): void {}

  public setup(): void {
    const editor = this.editor;
    editor.command.register(HEADING_KEY, context => {
      const sel = editor.selection.get();
      sel && editor.perform.applyLineMarks(sel, { [HEADING_KEY]: context.value });
    });
  }

  public match(attrs: AttributeMap): boolean {
    return !!attrs[HEADING_KEY];
  }

  @Priority(HEADING_SERIALIZE_PRIORITY)
  public serialize(context: SerializeContext): SerializeContext {
    const { op } = context;
    const level = op.attributes && op.attributes[HEADING_KEY];
    if (!level) return context;
    // 就地替换行标签以保留之前行级插件写入的样式
    replaceLineTag(context, level);
    return context;
  }

  public deserialize(context: DeserializeContext): DeserializeContext {
    const { delta, html } = context;
    if (!isHTMLElement(html)) return context;
    const tagName = html.tagName.toLowerCase();
    // h4~h6 丢弃标题标记, 仅保留文本
    if (HEADING_TAGS.indexOf(tagName) === -1) return context;
    applyLineMarker(delta, { [HEADING_KEY]: tagName });
    return context;
  }

  public renderLine(context: ReactLineContext): ReactNode {
    const attrs = context.attributes || {};
    const level = attrs[HEADING_KEY];
    switch (level) {
      case "h1":
        return <div className="block-kit-heading h1">{context.children}</div>;
      case "h2":
        return <div className="block-kit-heading h2">{context.children}</div>;
      case "h3":
        return <div className="block-kit-heading h3">{context.children}</div>;
      default:
        break;
    }
    return context.children;
  }
}
