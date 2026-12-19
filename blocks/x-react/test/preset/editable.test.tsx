import { EDITOR_EVENT, EDITOR_STATE, STATE_TO_RENDER } from "@block-kit/x-core";

import { BlockKitContext, useEditorStatic as useEditorSafe } from "../../src/hooks/use-editor";
import { ReadonlyContext, useReadonly } from "../../src/hooks/use-readonly";
import { Placeholder } from "../../src/model/ph";
import { BlockXModel } from "../../src/preset/block";
import { BlockKitX } from "../../src/preset/block-kit";
import { ZeroSpace } from "../../src/preset/zero";
import { block, createEditor, flush, renderView } from "../utils/editor";

describe("x-react placeholder", () => {
  it("should show placeholder for a block with a single empty text child", () => {
    const editor = createEditor({
      root: block("ROOT", undefined, { children: ["p"] }),
      p: block("text", undefined, { children: ["empty"] }),
      empty: block("text", ""),
    });
    const state = editor.state.getBlock("p");
    const container = renderView(
      <Placeholder editor={editor} state={state} placeholder={<span>输入内容</span>} />
    );
    expect(container.textContent).toBe("输入内容");
    expect(container.firstElementChild.style.position).toBe("absolute");
  });

  it("should not show placeholder when child has text", () => {
    const editor = createEditor({
      root: block("ROOT", undefined, { children: ["p"] }),
      p: block("text", undefined, { children: ["child"] }),
      child: block("text", "content"),
    });
    const container = renderView(
      <Placeholder
        editor={editor}
        state={editor.state.getBlock("p")}
        placeholder={<span>提示</span>}
      />
    );
    expect(container.textContent).toBe("");
  });

  it("should not show placeholder while composing", async () => {
    const editor = createEditor({
      root: block("ROOT", undefined, { children: ["p"] }),
      p: block("text", undefined, { children: ["empty"] }),
      empty: block("text", ""),
    });
    const container = renderView(
      <Placeholder
        editor={editor}
        state={editor.state.getBlock("p")}
        placeholder={<span>提示</span>}
      />
    );
    expect(container.textContent).toBe("提示");
    editor.event.trigger(EDITOR_EVENT.COMPOSITION_START, { preventDefault: () => void 0 } as never);
    await flush();
    expect(container.textContent).toBe("");
    editor.event.trigger(EDITOR_EVENT.COMPOSITION_END, { preventDefault: () => void 0 } as never);
    await flush();
    expect(container.textContent).toBe("提示");
  });
});

describe("x-react zero space", () => {
  it("should render zero width symbol and expose dom ref", () => {
    let ref: HTMLSpanElement | null = null;
    const editor = createEditor({ root: block("ROOT", undefined, { children: [] }) });
    const container = renderView(<ZeroSpace editor={editor} onRef={dom => (ref = dom)} />);
    const span = container.querySelector("span") as HTMLElement;
    expect(ref).toBe(span);
    expect(span.textContent?.length).toBeGreaterThan(0);
    // cursor 未开启时带有 NO_CURSOR 样式 (值由外部常量提供)
    expect(span.getAttribute("style")).toBeTruthy();
  });

  it("should show cursor style when cursor is true", () => {
    const editor = createEditor({ root: block("ROOT", undefined, { children: [] }) });
    const container = renderView(<ZeroSpace editor={editor} cursor />);
    const span = container.querySelector("span") as HTMLElement;
    expect(span.style.userSelect).not.toBe("none");
  });
});

describe("x-react contexts", () => {
  it("should expose readonly from context", () => {
    const Reader = () => {
      const { readonly } = useReadonly();
      return <span>{String(readonly)}</span>;
    };
    const on = renderView(
      <ReadonlyContext.Provider value>
        <Reader />
      </ReadonlyContext.Provider>
    );
    expect(on.textContent).toBe("true");
    const off = renderView(
      <ReadonlyContext.Provider value={false}>
        <Reader />
      </ReadonlyContext.Provider>
    );
    expect(off.textContent).toBe("false");
  });

  it("should expose editor via BlockKitContext", () => {
    const editor = createEditor({ root: block("ROOT", undefined, { children: [] }) });
    const Reader = () => {
      const { editor: e } = useEditorSafe();
      return <span>{e === editor ? "same" : "other"}</span>;
    };
    const container = renderView(
      <BlockKitContext.Provider value={editor}>
        <Reader />
      </BlockKitContext.Provider>
    );
    expect(container.textContent).toBe("same");
  });

  it("should sync readonly state to editor state", () => {
    const editor = createEditor({ root: block("ROOT", undefined, { children: [] }) });
    renderView(
      <BlockKitX editor={editor} readonly>
        <span>content</span>
      </BlockKitX>
    );
    expect(editor.state.get(EDITOR_STATE.READONLY)).toBe(true);
  });
});

describe("x-react imperative render", () => {
  it("should register render callback in STATE_TO_RENDER", () => {
    const editor = createEditor({ root: block("ROOT", undefined, { children: [] }) });
    const state = editor.state.getBlock("root");
    const renders = 0;
    // BlockXModel 挂载时会把 forceUpdate 注册到 STATE_TO_RENDER
    renderView(<BlockXModel editor={editor} state={state} />);
    const callback = STATE_TO_RENDER.get(state);
    expect(typeof callback).toBe("function");
    void renders;
  });
});
