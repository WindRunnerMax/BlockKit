import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";

import { BlockXPlugin } from "../../src/plugin";
import type {
  ReactBlockContext,
  ReactBlockWrapContext,
  ReactTextWrapContext,
} from "../../src/plugin/types";
import { BlockXModel } from "../../src/preset/block";
import { blockPropsAreEqual } from "../../src/utils/block-state";
import { BLOCK_CH_CLASS } from "../../src/utils/constant";
import { block, createEditor, flush, renderView } from "../utils/editor";

/**
 * 只处理文本包裹的插件 (纯文本类块)
 * @param key 块类型
 */
const createTextPlugin = (key: string) => {
  const calls = { textWrap: 0, blockWrap: 0 };
  class TextPlugin extends BlockXPlugin {
    public key = key;
    public setup() {}
    public destroy() {}
    public renderTextWrap(context: ReactTextWrapContext) {
      if (context.state.type !== key) return context.children;
      calls.textWrap++;
      return <span className="text-wrap">{context.children}</span>;
    }
    public renderBlockWrap(context: ReactBlockWrapContext) {
      if (context.state.type !== key) return context.children;
      calls.blockWrap++;
      context.classList.push("block-wrap");
      return context.children;
    }
  }
  return { plugin: new TextPlugin(), calls };
};

/**
 * 容器块插件: 只实现 renderBlock, 不处理文本
 * @param key 块类型
 */
const createContainerPlugin = (key: string) => {
  const calls = { block: 0 };
  class ContainerPlugin extends BlockXPlugin {
    public key = key;
    public setup() {}
    public destroy() {}
    public renderBlock(context: ReactBlockContext) {
      if (context.state.type !== key) return context.children;
      calls.block++;
      return (
        <section className="block-render">
          <BlockXModel editor={this.editor} state={context.state} />
        </section>
      );
    }
  }
  return { plugin: new ContainerPlugin(), calls };
};

/**
 * 标题插件: 按级别输出不同的包裹类名
 */
class HeadingPlugin extends BlockXPlugin {
  public key = "heading";
  public setup() {}
  public destroy() {}
  public renderTextWrap(context: ReactTextWrapContext) {
    if (context.state.type !== "heading") return context.children;
    const level = context.state.data.level as string;
    return <div className={`heading-${level}`}>{context.children}</div>;
  }
}

const renderRoot = (editor: ReturnType<typeof createEditor>) =>
  renderView(<BlockXModel editor={editor} state={editor.state.getBlock("root")} />);

const wrapOf = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-block-id="${id}"]`) as HTMLElement;

const childIds = (container: HTMLElement) =>
  Array.from(container.querAll?.(".block-kit-x-block-wrap") || container.querySelectorAll(".block-kit-x-block-wrap")).map(
    el => el.getAttribute("data-block-id")
  );

describe("x-react block view: render structure", () => {
  it("text block: wrap > text-wrap > text content", () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      { root: block("ROOT", undefined, { children: ["a"] }), a: block("text", "hello") },
      [text.plugin]
    );
    const container = renderRoot(editor);

    const wrap = wrapOf(container, "a");
    expect(wrap).toBeTruthy();
    expect(wrap.className).toContain("block-kit-x-block-wrap");
    expect(wrap.className).toContain("block-wrap");
    expect(wrap.getAttribute("data-block-type")).toBe("text");
    // 包裹层是插件文本包裹的直接父级
    const textWrap = wrap.firstElementChild as HTMLElement;
    expect(textWrap.className).toBe("text-wrap");
    expect(textWrap.textContent).toBe("hello");
    // 纯文本块没有子块容器
    expect(wrap.querySelector(`.${BLOCK_CH_CLASS}`)).toBeNull();
    expect(text.calls).toEqual({ textWrap: 1, blockWrap: 1 });
  });

  it("container block: wrap > renderBlock > children wraps", () => {
    const container = createContainerPlugin("quote");
    const text = createTextPlugin("text");
    const editor = createEditor(
      {
        root: block("ROOT", undefined, { children: ["q"] }),
        q: block("quote", undefined, { children: ["a", "b"] }),
        a: block("text", "A"),
        b: block("text", "B"),
      },
      [container.plugin, text.plugin]
    );
    const view = renderRoot(editor);

    const wrap = wrapOf(view, "q");
    expect(wrap).toBeTruthy();
    // 容器块由 renderBlock 渲染, 其内是子块的包裹节点
    const section = wrap.firstElementChild as HTMLElement;
    expect(section.tagName).toBe("SECTION");
    expect(section.className).toBe("block-render");
    const inner = Array.from(section.querySelectorAll(".block-kit-x-block-wrap")) as HTMLElement[];
    expect(inner.map(el => el.getAttribute("data-block-id"))).toEqual(["a", "b"]);
    // 嵌套的子块同样带有文本包裹层
    expect(inner[0].querySelector(".text-wrap")?.textContent).toBe("A");
    expect(inner[1].querySelector(".text-wrap")?.textContent).toBe("B");
    // 容器块自身没有文本, 不会有文本包裹层和子块容器
    expect(wrap.querySelector(`.${BLOCK_CH_CLASS}`)).toBeNull();
    expect(container.calls.block).toBe(1);
  });

  it("block with text and children renders a children container between them", () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      {
        root: block("ROOT", undefined, { children: ["p"] }),
        p: block("text", "parent", { children: ["c"] }),
        c: block("text", "child"),
      },
      [text.plugin]
    );
    const view = renderRoot(editor);

    const wrap = wrapOf(view, "p");
    const childrenBox = wrap.querySelector(`.${BLOCK_CH_CLASS}`) as HTMLElement;
    expect(childrenBox).toBeTruthy();
    // 顺序: 文本包裹层在前, 子块容器在后
    expect(wrap.firstElementChild.className).toBe("text-wrap");
    expect(wrap.children[1]).toBe(childrenBox);
    expect(childrenBox.querySelector('[data-block-id="c"] .text-wrap')?.textContent).toBe("child");
  });

  it("root renders children in order without a wrapper of its own", () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      {
        root: block("ROOT", undefined, { children: ["a", "b", "c"] }),
        a: block("text", "A"),
        b: block("text", "B"),
        c: block("text", "C"),
      },
      [text.plugin]
    );
    const view = renderRoot(editor);
    expect(childIds(view)).toEqual(["a", "b", "c"]);
    // 根块自身不渲染包裹节点
    expect(wrapOf(view, "root")).toBeNull();
  });

  it("deep nesting keeps parent-child structure level by level", () => {
    const container = createContainerPlugin("quote");
    const text = createTextPlugin("text");
    const editor = createEditor(
      {
        root: block("ROOT", undefined, { children: ["q1"] }),
        q1: block("quote", undefined, { children: ["q2"] }),
        q2: block("quote", undefined, { children: ["leaf"] }),
        leaf: block("text", "deep"),
      },
      [container.plugin, text.plugin]
    );
    const view = renderRoot(editor);
    const q1 = wrapOf(view, "q1");
    const q2 = q1.querySelector(".block-render") as HTMLElement;
    expect(q2).toBeTruthy();
    // section 内是 q2 的包裹节点, 其中再嵌套 leaf 的包裹节点
    const q2Wrap = q2.querySelector('[data-block-id="q2"]') as HTMLElement;
    expect(q2Wrap).toBeTruthy();
    const leafWrap = q2.querySelector('[data-block-id="leaf"]') as HTMLElement;
    expect(leafWrap.querySelector(".text-wrap")?.textContent).toBe("deep");
    // 块状态与 DOM 一一对应
    expect(editor.model.getBlockNode(editor.state.getBlock("q2"))).toBe(q2Wrap);
  });
});

describe("x-react block view: re-render on attribute change", () => {
  it("re-runs renderTextWrap when type changes but text stays the same", async () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      {
        root: block("ROOT", undefined, { children: ["a"] }),
        a: block("heading", "title", { level: "h2" }),
      },
      [new HeadingPlugin(), text.plugin]
    );
    const view = renderRoot(editor);
    expect(wrapOf(view, "a").querySelector(".heading-h2")).toBeTruthy();

    editor.state.apply(
      [
        editor.perform.atom.updateObjectAttr("a", ["type"], "text"),
        editor.perform.atom.updateObjectAttr("a", ["level"], void 0),
      ],
      { autoCaret: false }
    );
    await flush();

    const wrap = wrapOf(view, "a");
    expect(wrap.getAttribute("data-block-type")).toBe("text");
    expect(wrap.querySelector(".heading-h2")).toBeNull();
    expect(wrap.querySelector(".text-wrap")?.textContent).toBe("title");
  });

  it("re-runs renderTextWrap when only the heading level changes", async () => {
    const editor = createEditor(
      {
        root: block("ROOT", undefined, { children: ["a"] }),
        a: block("heading", "title", { level: "h2" }),
      },
      [new HeadingPlugin()]
    );
    const view = renderRoot(editor);
    expect(wrapOf(view, "a").querySelector(".heading-h2")).toBeTruthy();

    editor.state.apply([editor.perform.atom.updateObjectAttr("a", ["level"], "h3")], {
      autoCaret: false,
    });
    await flush();

    const wrap = wrapOf(view, "a");
    expect(wrap.querySelector(".heading-h2")).toBeNull();
    expect(wrap.querySelector(".heading-h3")?.textContent).toBe("title");
  });

  it("renders inserted child in position and keeps existing nodes mounted", async () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      { root: block("ROOT", undefined, { children: ["a"] }), a: block("text", "A") },
      [text.plugin]
    );
    const view = renderRoot(editor);
    const before = wrapOf(view, "a");

    const created = editor.perform.atom.create(block("text", "B") as never);
    editor.state.apply([created, ...editor.perform.atom.insert("root", 1, created)], {
      autoCaret: false,
    });
    await flush();

    expect(childIds(view)).toEqual(["a", created.id]);
    // 原有节点未被重新挂载
    expect(wrapOf(view, "a")).toBe(before);
    expect(wrapOf(view, created.id).querySelector(".text-wrap")?.textContent).toBe("B");
  });

  it("removes wrap of deleted child", async () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      { root: block("ROOT", undefined, { children: ["a", "b"] }), a: block("text", "A"), b: block("text", "B") },
      [text.plugin]
    );
    const view = renderRoot(editor);
    expect(childIds(view)).toEqual(["a", "b"]);

    editor.state.apply([editor.perform.atom.remove("root", 0)], { autoCaret: false });
    await flush();

    expect(childIds(view)).toEqual(["b"]);
  });

  it("updates text content in place without re-running wrap hooks", async () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      { root: block("ROOT", undefined, { children: ["a"] }), a: block("text", "A") },
      [text.plugin]
    );
    const view = renderRoot(editor);
    const wrapBefore = wrapOf(view, "a");

    editor.state.apply([editor.perform.atom.updateText("a", { ops: [{ retain: 1 }, { insert: "B" }] })], {
      autoCaret: false,
    });
    await flush();

    expect(wrapOf(view, "a")).toBe(wrapBefore);
    expect(view.querySelector('[data-block-id="a"] .text-wrap')?.textContent).toBe("AB");
  });
});

describe("blockPropsAreEqual", () => {
  const state = (overrides: Partial<{ linear: number; delta: unknown; children: unknown }>) =>
    ({
      linear: 1,
      data: { delta: [], children: [], ...overrides },
    }) as never;

  it("treats same references as equal", () => {
    const editor = {} as never;
    const s = state({});
    expect(blockPropsAreEqual({ editor, state: s }, { editor, state: s })).toBe(true);
  });

  it("detects changes of editor, linear, delta or children", () => {
    const editor = {} as never;
    const base = { editor, state: state({}) };
    expect(blockPropsAreEqual(base, { editor: {} as never, state: base.state })).toBe(false);
    expect(
      blockPropsAreEqual(base, { editor, state: state({ linear: 2, delta: [], children: [] }) })
    ).toBe(false);
    expect(
      blockPropsAreEqual(base, { editor, state: state({ delta: [{}] as never }) })
    ).toBe(false);
    expect(
      blockPropsAreEqual(base, { editor, state: state({ children: ["x"] as never }) })
    ).toBe(false);
  });

  it("does not re-render wrap on selection change only", async () => {
    const text = createTextPlugin("text");
    const editor = createEditor(
      { root: block("ROOT", undefined, { children: ["a"] }), a: block("text", "A") },
      [text.plugin]
    );
    renderRoot(editor);
    expect(text.calls.blockWrap).toBe(1);
    editor.selection.set(new Range([Entry.create("a", POINT_TYPE.BLOCK)]));
    await flush();
    expect(text.calls.blockWrap).toBe(1);
  });
});
