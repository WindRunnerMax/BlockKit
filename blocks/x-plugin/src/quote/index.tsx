import "./styles/index.scss";

import { IconQuote } from "@arco-design/web-react/icon";
import { getId } from "@block-kit/utils";
import type { DeserializeContext, SerializeContext } from "@block-kit/x-core";
import type { ReactBlockContext } from "@block-kit/x-react";
import { BlockXModel, BlockXPlugin } from "@block-kit/x-react";

import type { NavigatorResult } from "../navigator/types";
import { BlockConvert } from "../shared/modules/block-convert";
import { DEFINE_QUOTE_TYPE, QUOTE_KEY } from "./types/index";

export class QuoteXPlugin extends BlockXPlugin {
  public key: string = QUOTE_KEY;

  public setup(): void {
    BlockConvert.register(this.editor, QUOTE_KEY, DEFINE_QUOTE_TYPE);
  }

  public destroy(): void {}

  public serialize(context: SerializeContext): boolean {
    if (context.state.type !== QUOTE_KEY) return false;
    const el = document.createElement("blockquote");
    context.html.appendChild(el);
    return true;
  }

  public deserialize(context: DeserializeContext): boolean {
    const node = context.html;
    if (!(node instanceof Element)) return false;
    if (node.tagName.toLowerCase() !== "blockquote") return false;
    // 子块由外层递归处理, 这里仅创建容器块
    context.blocks.push({
      id: getId(20),
      version: 1,
      data: {
        parent: "",
        type: QUOTE_KEY,
        children: [],
      },
    });
    return true;
  }

  public renderBlock(context: ReactBlockContext): React.ReactNode {
    const state = context.state;
    if (process.env.NODE_ENV === "development") {
      if ("delta" in state.data) {
        console.warn("Quote Block should not have delta field.");
      }
    }
    return (
      <div className="block-kit-x-quote">
        <BlockXModel editor={this.editor} state={state}></BlockXModel>
      </div>
    );
  }

  public renderNavigator(): NavigatorResult {
    return {
      simple: context => {
        if (context.state.type !== QUOTE_KEY) return void 0;
        return { el: <IconQuote /> };
      },
    };
  }
}
