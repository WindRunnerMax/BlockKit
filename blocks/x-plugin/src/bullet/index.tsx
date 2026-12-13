import { IconUnorderedList } from "@arco-design/web-react/icon";
import type { EventContext } from "@block-kit/utils";
import { Bind, getId } from "@block-kit/utils";
import type { DeserializeContext, SerializeContext } from "@block-kit/x-core";
import { EDITOR_EVENT } from "@block-kit/x-core";
import { Point } from "@block-kit/x-core";
import type { ReactBlockContext, ReactBlockWrapContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";

import type { NavigatorResult } from "../navigator/types";
import { BlockConvert } from "../shared/modules/block-convert";
import { getBlockText } from "../shared/utils/clipboard";
import { inheritLineProperties } from "../shared/utils/input";
import { BULLET_KEY, DEFINE_BULLET_TYPE } from "./types/index";
import { BulletText } from "./view/bullet";

export class BulletXPlugin extends BlockXPlugin {
  public key: string = BULLET_KEY;

  public constructor() {
    super();
    BlockConvert.register(this.editor, BULLET_KEY, DEFINE_BULLET_TYPE);
    this.editor.event.on(EDITOR_EVENT.BEFORE_INPUT, this.onBeforeInput, 99);
  }

  public destroy(): void {
    this.editor.event.off(EDITOR_EVENT.BEFORE_INPUT, this.onBeforeInput);
  }

  public serialize(context: SerializeContext): boolean {
    const state = context.state;
    if (state.type !== BULLET_KEY) return false;
    const li = document.createElement("li");
    li.appendChild(document.createTextNode(getBlockText(state.toBlock())));
    // 同级连续的 bullet 块合并到同一个 ul
    const last = context.html.lastChild;
    const ul =
      last instanceof Element && last.tagName.toLowerCase() === "ul"
        ? last
        : context.html.appendChild(document.createElement("ul"));
    ul.appendChild(li);
    return true;
  }

  public deserialize(context: DeserializeContext): boolean {
    const node = context.html;
    if (!(node instanceof Element)) return false;
    const tag = node.tagName.toLowerCase();
    if (tag !== "li") return false;
    const parent = node.parentElement;
    if (!parent || parent.tagName.toLowerCase() !== "ul") return false;
    context.blocks.push({
      id: getId(20),
      version: 1,
      data: {
        parent: "",
        type: BULLET_KEY,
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
      if (!state || state.type !== BULLET_KEY) return void 0;
      const data = state.data;
      // 存在缩进时, 表现为连续的同级节点回车创建同级节点, 存在子节点则作为当前节点的首个子节点
      inheritLineProperties(this.editor, e, context, sel, data);
    }
  }

  public renderNavigator(): NavigatorResult {
    return {
      icon: context => {
        if (context.state.type !== BULLET_KEY) return void 0;
        return { el: <IconUnorderedList /> };
      },
    };
  }

  public renderTextWrap(context: ReactBlockWrapContext): React.ReactNode {
    const state = context.state;
    if (state.type !== BULLET_KEY) return context.children;
    return <BulletText context={context}>{context.children}</BulletText>;
  }

  public renderBlock(context: ReactBlockContext): React.ReactNode {
    context.childClsList.push("block-kit-x-bullet-children");
    return context.children;
  }
}
