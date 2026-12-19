import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";

import { BlockXPlugin } from "../../src/plugin";
import type { ReactBlockWrapContext } from "../../src/plugin/types";
import { BlockXModel } from "../../src/preset/block";
import { BlockXWrapModel } from "../../src/preset/block-wrap";
import { block, createEditor, flush, renderView } from "../utils/editor";

describe("x-react block wrap view", () => {
  it("should render block with data attributes and register dom model", () => {
    const editor = createEditor({
      root: block("ROOT", undefined, { children: ["a"] }),
      a: block("text", "hello"),
    });
    // 根块的内部结构会为每个子块渲染一个包裹节点
    const container = renderView(
      <BlockXModel editor={editor} state={editor.state.getBlock("root")} />
    );
    const wrap = container.querySelector(".block-kit-x-block-wrap") as HTMLElement;
    expect(wrap).toBeTruthy();
    expect(wrap.getAttribute("data-block-id")).toBe("a");
    expect(wrap.getAttribute("data-block-type")).toBe("text");
    expect(container.textContent).toContain("hello");
    // 包裹节点挂载后会登记到模型层, 可由块状态反查 DOM
    expect(editor.model.getBlockNode(editor.state.getBlock("a"))).toBe(wrap);
    expect(editor.model.getBlockState(wrap)?.id).toBe("a");
  });

  it("should apply className / style from renderBlockWrap", () => {
    class WrapPlugin extends BlockXPlugin {
      public key = "text";
      public setup() {}
      public destroy() {}
      public renderBlockWrap(context: ReactBlockWrapContext) {
        context.classList.push("custom-wrap");
        return context.children;
      }
    }
    const editor = createEditor(
      { root: block("ROOT", undefined, { children: ["a"] }), a: block("text", "x") },
      [new WrapPlugin()]
    );
    const container = renderView(
      <BlockXModel editor={editor} state={editor.state.getBlock("root")} />
    );
    expect(container.querySelector(".custom-wrap")).toBeTruthy();
  });

  it("should toggle selected cover when block selection changes", async () => {
    const editor = createEditor({
      root: block("ROOT", undefined, { children: ["a"] }),
      a: block("text", "hello"),
    });
    const container = renderView(
      <BlockXModel editor={editor} state={editor.state.getBlock("root")} />
    );
    expect(container.querySelector(".block-kit-x-selected-cover")).toBeNull();
    editor.selection.set(new Range([Entry.create("a", POINT_TYPE.BLOCK)]));
    await flush();
    expect(container.querySelector(".block-kit-x-selected-cover")).toBeTruthy();
    editor.selection.set(new Range([Entry.create("a", POINT_TYPE.TEXT, 0, 0)]));
    await flush();
    expect(container.querySelector(".block-kit-x-selected-cover")).toBeNull();
  });
});
