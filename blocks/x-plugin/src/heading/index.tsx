import "./styles/index.scss";

import { IconH1, IconH2, IconH3 } from "@arco-design/web-react/icon";
import { getId } from "@block-kit/utils";
import type { DeserializeContext, SerializeContext } from "@block-kit/x-core";
import type { BlockDataType } from "@block-kit/x-json";
import type { ReactTextWrapContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";

import type { NavigatorResult } from "../navigator/types";
import { BlockConvert } from "../shared/modules/block-convert";
import { getBlockText } from "../shared/utils/clipboard";
import { DEFINE_HEADING_TYPE, HEADING_KEY } from "./types/index";

/** 支持的标题标签 */
const HEADING_TAGS = ["h1", "h2", "h3"];

export class HeadingXPlugin extends BlockXPlugin {
  public key: string = HEADING_KEY;

  public constructor() {
    super();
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
    };
  }

  public renderTextWrap(context: ReactTextWrapContext): React.ReactNode {
    if (context.state.type !== HEADING_KEY) return context.children;
    const data = context.state.data as BlockDataType<typeof HEADING_KEY>;
    return <div className={`block-kit-x-heading-${data.level}`}>{context.children}</div>;
  }
}
