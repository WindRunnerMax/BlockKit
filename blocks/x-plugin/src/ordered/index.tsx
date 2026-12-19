import {
  IconH1,
  IconH2,
  IconH3,
  IconOrderedList,
  IconUnorderedList,
} from "@arco-design/web-react/icon";
import type { EventContext } from "@block-kit/utils";
import { Bind, getId } from "@block-kit/utils";
import type { DeserializeContext, SerializeContext } from "@block-kit/x-core";
import { EDITOR_EVENT, Point } from "@block-kit/x-core";
import type { BlockDataType } from "@block-kit/x-json";
import type { ReactBlockContext, ReactBlockWrapContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";

import { BULLET_KEY } from "../bullet/types";
import { HEADING_KEY } from "../heading/types";
import type { NavigatorResult } from "../navigator/types";
import { TextIcon } from "../shared/icons/text";
import { BlockConvert } from "../shared/modules/block-convert";
import { getBlockText } from "../shared/utils/clipboard";
import { inheritLineProperties } from "../shared/utils/input";
import { TEXT_KEY } from "../text/types";
import type { XOrderedStore } from "./types/index";
import { DEFINE_ORDERED_TYPE, ORDERED_KEY } from "./types/index";
import { updateNewOrderList } from "./utils/serial";
import { OrderText } from "./view/order";

export class OrderedXPlugin extends BlockXPlugin {
  public key: string = ORDERED_KEY;
  public store: XOrderedStore = {};

  public setup(): void {
    BlockConvert.register(this.editor, ORDERED_KEY, DEFINE_ORDERED_TYPE);
    this.editor.event.on(EDITOR_EVENT.BEFORE_INPUT, this.onBeforeInput, 99);
  }

  public destroy(): void {
    this.store = {};
    this.editor.event.off(EDITOR_EVENT.BEFORE_INPUT, this.onBeforeInput);
  }

  public serialize(context: SerializeContext): boolean {
    const state = context.state;
    if (state.type !== ORDERED_KEY) return false;
    const data = state.data as BlockDataType<typeof ORDERED_KEY>;
    const li = document.createElement("li");
    li.appendChild(document.createTextNode(getBlockText(state.toBlock())));
    // 同级连续的 ordered 块合并到同一个 ol
    const last = context.html.lastChild;
    let ol: Element;
    if (last instanceof Element && last.tagName.toLowerCase() === "ol") {
      ol = last;
    } else {
      ol = document.createElement("ol");
      const start = data.start;
      if (typeof start === "number" && start > 1) {
        ol.setAttribute("start", String(start));
      }
      context.html.appendChild(ol);
    }
    ol.appendChild(li);
    return true;
  }

  public deserialize(context: DeserializeContext): boolean {
    const node = context.html;
    if (!(node instanceof Element)) return false;
    const tag = node.tagName.toLowerCase();
    if (tag !== "li") return false;
    const parent = node.parentElement;
    if (!parent || parent.tagName.toLowerCase() !== "ol") return false;
    const start = Number(parent.getAttribute("start") || -1);
    context.blocks.push({
      id: getId(20),
      version: 1,
      data: {
        parent: "",
        type: ORDERED_KEY,
        start: Number.isFinite(start) ? start : -1,
        delta: node.textContent ? [{ insert: node.textContent }] : [],
        children: [],
      },
    });
    return true;
  }

  @Bind
  protected onBeforeInput(e: InputEvent, context: EventContext) {
    const sel = this.editor.selection.get();
    const firstPoint = sel && sel.getFirstPoint();
    if (firstPoint && Point.isText(firstPoint)) {
      const state = this.editor.state.getBlock(firstPoint.id);
      if (!state || state.type !== ORDERED_KEY) return void 0;
      const data = { ...state.data } as BlockDataType<"ordered">;
      data.start = -1;
      inheritLineProperties(this.editor, e, context, sel, data);
      updateNewOrderList(this.store, state);
      const nextSel = this.editor.selection.get();
      const selFirstPoint = nextSel && nextSel.getFirstPoint();
      const selBlock = selFirstPoint && this.editor.state.getBlock(selFirstPoint.id);
      selBlock && updateNewOrderList(this.store, selBlock);
    }
  }

  public renderNavigator(): NavigatorResult {
    return {
      icon: context => {
        if (context.state.type !== ORDERED_KEY) return void 0;
        return { el: <IconOrderedList /> };
      },
      // 有序列表项可转为: 文本 / 标题 (h1/h2/h3) / 无序列表
      convert: context => {
        if (context.state.type !== ORDERED_KEY) return null;
        return [
          { key: "text", to: TEXT_KEY, icon: <TextIcon />, text: "文本" },
          { key: "h1", to: HEADING_KEY, icon: <IconH1 />, text: "标题1", merge: { level: "h1" } },
          { key: "h2", to: HEADING_KEY, icon: <IconH2 />, text: "标题2", merge: { level: "h2" } },
          { key: "h3", to: HEADING_KEY, icon: <IconH3 />, text: "标题3", merge: { level: "h3" } },
          { key: "bullet", to: BULLET_KEY, icon: <IconUnorderedList />, text: "无序列表" },
        ];
      },
    };
  }

  public renderTextWrap(context: ReactBlockWrapContext): React.ReactNode {
    const state = context.state;
    if (state.data.type !== ORDERED_KEY) return context.children;
    const start = state.data.start || -1;
    return (
      <OrderText start={start} store={this.store} context={context}>
        {context.children}
      </OrderText>
    );
  }

  public renderBlock(context: ReactBlockContext): React.ReactNode {
    context.childClsList.push("block-kit-x-order-children");
    return context.children;
  }
}
