import { IconPlus } from "@arco-design/web-react/icon";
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

import type { NavigatorResult } from "../navigator/types";
import { TextIcon } from "../shared/icons/text";
import { BlockConvert } from "../shared/modules/block-convert";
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
      icon: context => {
        const state = context.state;
        if (state.type === TEXT_KEY) return { el: <TextIcon /> };
        // 兜底: 空块展示加号图标, 其余交给对应类型的插件
        if (!state.length && !state.children.length) return { el: <IconPlus /> };
        return void 0;
      },
    };
  }
}
