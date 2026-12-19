import {
  IconH1,
  IconH2,
  IconH3,
  IconOrderedList,
  IconQuote,
  IconUnorderedList,
} from "@arco-design/web-react/icon";
import { Priority } from "@block-kit/react";
import { getId } from "@block-kit/utils";
import type {
  CreateTextEditorContext,
  DeserializeContext,
  SerializeContext,
} from "@block-kit/x-core";
import type { TextEditor } from "@block-kit/x-core";
import { BlockXPlugin } from "@block-kit/x-react";
import type { ReactNode } from "react";

import { BULLET_KEY } from "../bullet/types";
import { HEADING_KEY } from "../heading/types";
import type { NavigatorResult } from "../navigator/types";
import { ORDERED_KEY } from "../ordered/types";
import { QUOTE_KEY } from "../quote/types";
import { TextIcon } from "../shared/icons/text";
import { BlockConvert } from "../shared/modules/block-convert";
import { wrapIntoQuote } from "../shared/utils/block-create";
import { createTextData, getBlockText } from "../shared/utils/clipboard";
import { createComplexTextEditor } from "../shared/utils/text";
import type { RenderToolbarContext } from "../toolbar/utils/schedule";
import { TextTools } from "./modules/tool-basic";
import type { TextXPluginOptions } from "./types";
import { DEFINE_TEXT_TYPE, TEXT_KEY } from "./types";

export class TextXPlugin extends BlockXPlugin {
  public key: string = TEXT_KEY;

  public constructor(public options: TextXPluginOptions = {}) {
    super();
  }

  public setup(): void {
    BlockConvert.register(this.editor, TEXT_KEY, DEFINE_TEXT_TYPE);
  }

  public destroy(): void {}

  public willCreateTextEditor(context: CreateTextEditorContext): TextEditor {
    return createComplexTextEditor(context);
  }

  public renderToolbar(context: RenderToolbarContext): ReactNode {
    return <TextTools key={this.key} context={context} filterXSS={this.options.filterXSS} />;
  }

  public serialize(context: SerializeContext): boolean {
    const state = context.state;
    if (state.type !== TEXT_KEY) return false;
    const el = document.createElement("p");
    el.appendChild(document.createTextNode(getBlockText(state.toBlock())));
    context.html.appendChild(el);
    return true;
  }

  public deserialize(context: DeserializeContext): boolean {
    const node = context.html;
    if (!(node instanceof Element)) return false;
    const tag = node.tagName.toLowerCase();
    if (tag !== "p" && tag !== "div") return false;
    // 存在子块级元素时交给递归处理
    const hasBlockChild = Array.from(node.children).some(child =>
      ["p", "div", "blockquote", "ul", "ol", "pre", "h1", "h2", "h3", "h4", "h5", "h6"].includes(
        child.tagName.toLowerCase()
      )
    );
    if (hasBlockChild) return false;
    context.blocks.push({
      id: getId(20),
      version: 1,
      data: createTextData(node.textContent || ""),
    });
    return true;
  }

  @Priority(99999)
  public renderNavigator(): NavigatorResult {
    return {
      // 文本块 hover 展示 T 图标; 空文本块不提供 (交给 EmptyLineNavPlugin 的加号)
      icon: context => {
        const state = context.state;
        if (state.type !== TEXT_KEY) return void 0;
        if (!state.length && !state.children.length) return void 0;
        return { el: <TextIcon /> };
      },
      // 文本块可转为: 标题 (h1/h2/h3) / 引用块 (整块包进引用容器) / 无序列表 / 有序列表
      convert: context => {
        if (context.state.type !== TEXT_KEY) return null;
        return [
          { key: "h1", to: HEADING_KEY, icon: <IconH1 />, text: "标题1", merge: { level: "h1" } },
          { key: "h2", to: HEADING_KEY, icon: <IconH2 />, text: "标题2", merge: { level: "h2" } },
          { key: "h3", to: HEADING_KEY, icon: <IconH3 />, text: "标题3", merge: { level: "h3" } },
          {
            key: "quote",
            to: QUOTE_KEY,
            icon: <IconQuote />,
            text: "引用块",
            transform: wrapIntoQuote,
          },
          { key: "bullet", to: BULLET_KEY, icon: <IconUnorderedList />, text: "无序列表" },
          { key: "ordered", to: ORDERED_KEY, icon: <IconOrderedList />, text: "有序列表" },
        ];
      },
    };
  }
}
