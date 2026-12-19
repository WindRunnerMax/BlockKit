import "./styles/index.scss";

import {
  IconH1,
  IconH2,
  IconH3,
  IconOrderedList,
  IconQuote,
  IconUnorderedList,
} from "@arco-design/web-react/icon";
import { getId } from "@block-kit/utils";
import type { DeserializeContext, SerializeContext } from "@block-kit/x-core";
import type { BlockDataType } from "@block-kit/x-json";
import type { ReactTextWrapContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";

import { BULLET_KEY } from "../bullet/types";
import type { NavigatorConvertItem, NavigatorResult } from "../navigator/types";
import { ORDERED_KEY } from "../ordered/types";
import { QUOTE_KEY } from "../quote/types";
import { TextIcon } from "../shared/icons/text";
import { BlockConvert } from "../shared/modules/block-convert";
import { createConvertChanges, wrapIntoQuote } from "../shared/utils/block-create";
import { getBlockText } from "../shared/utils/clipboard";
import { TEXT_KEY } from "../text/types";
import { DEFINE_HEADING_TYPE, HEADING_KEY } from "./types/index";

/** 支持的标题标签 */
const HEADING_TAGS = ["h1", "h2", "h3"];

export class HeadingXPlugin extends BlockXPlugin {
  public key: string = HEADING_KEY;

  public setup(): void {
    BlockConvert.register(this.editor, HEADING_KEY, DEFINE_HEADING_TYPE);
  }

  public destroy(): void {}

  public serialize(context: SerializeContext): boolean {
    const state = context.state;
    if (state.type !== HEADING_KEY) return false;
    const data = state.data as BlockDataType<typeof HEADING_KEY>;
    const tag = HEADING_TAGS.includes(data.level) ? data.level : "h1";
    const el = document.createElement(tag);
    el.appendChild(document.createTextNode(getBlockText(state.toBlock())));
    context.html.appendChild(el);
    return true;
  }

  public deserialize(context: DeserializeContext): boolean {
    const node = context.html;
    if (!(node instanceof Element)) return false;
    const tag = node.tagName.toLowerCase();
    if (!HEADING_TAGS.includes(tag)) return false;
    context.blocks.push({
      id: getId(20),
      version: 1,
      data: {
        parent: "",
        type: HEADING_KEY,
        level: tag,
        delta: node.textContent ? [{ insert: node.textContent }] : [],
        children: [],
      },
    });
    return true;
  }

  public renderNavigator(): NavigatorResult {
    return {
      icon: context => {
        const state = context.state;
        if (state.type !== HEADING_KEY) return void 0;
        const data = state.data as BlockDataType<typeof HEADING_KEY>;
        const el = data.level === "h2" ? <IconH2 /> : data.level === "h3" ? <IconH3 /> : <IconH1 />;
        return { el };
      },
      // 标题可转为: 其他级别的标题 (改 level) / 文本 (删 level) / 引用块 / 无序 / 有序列表
      convert: context => {
        if (context.state.type !== HEADING_KEY) return null;
        const level = (context.state.data as BlockDataType<typeof HEADING_KEY>).level;
        const items: NavigatorConvertItem[] = [
          {
            key: "text",
            to: TEXT_KEY,
            icon: <TextIcon />,
            text: "文本",
            transform: ctx => createConvertChanges(ctx, TEXT_KEY),
          },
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
        // 当前已是该级别的标题时不展示
        return items.filter(item => item.key !== level);
      },
    };
  }

  public renderTextWrap(context: ReactTextWrapContext): React.ReactNode {
    if (context.state.type !== HEADING_KEY) return context.children;
    const data = context.state.data as BlockDataType<typeof HEADING_KEY>;
    return <div className={`block-kit-x-heading-${data.level}`}>{context.children}</div>;
  }
}
