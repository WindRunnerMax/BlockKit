import { BlockEditor } from "@block-kit/x-core";

import { deleteBlock, insertBelow } from "../../src/navigator/modules/actions";
import { BlockConvert } from "../../src/shared/modules/block-convert";
import { createConvertChanges, wrapIntoQuote } from "../../src/shared/utils/block-create";

/**
 * 构造测试用编辑器数据
 */
const getBlocks = () => ({
  root: {
    id: "root",
    version: 1,
    data: { type: "ROOT", children: ["block1", "block2", "block3"], parent: "root" },
  },
  block1: {
    id: "block1",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "A" }], parent: "root" },
  },
  block2: {
    id: "block2",
    version: 1,
    data: { type: "heading", level: "h1", children: [], delta: [{ insert: "B" }], parent: "root" },
  },
  block3: {
    id: "block3",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "C" }], parent: "root" },
  },
});

/**
 * 创建编辑器实例并注册块类型定义
 */
const createEditor = () => {
  const editor = new BlockEditor({ initial: getBlocks() as never });
  BlockConvert.register(editor, "text", { type: "text", delta: [] });
  BlockConvert.register(editor, "heading", { type: "heading", level: "h1", delta: [] });
  BlockConvert.register(editor, "ordered", { type: "ordered", start: -1, delta: [] });
  BlockConvert.register(editor, "code", { type: "code", language: "", delta: [] });
  BlockConvert.register(editor, "quote", { type: "quote" });
  return editor;
};

describe("navigator actions", () => {
  it("should delete block and focus neighbor", () => {
    const editor = createEditor();
    deleteBlock(editor, editor.state.getBlock("block2")!);
    expect(editor.state.getRootBlock().data.children).toEqual(["block1", "block3"]);
    const selection = editor.selection.get();
    expect(selection).toBeTruthy();
    expect(selection!.at(0)!.id).toBe("block1");
  });

  it("should focus next block when deleting first block", () => {
    const editor = createEditor();
    deleteBlock(editor, editor.state.getBlock("block1")!);
    expect(editor.state.getRootBlock().data.children).toEqual(["block2", "block3"]);
    const selection = editor.selection.get();
    expect(selection!.at(0)!.id).toBe("block2");
  });

  it("should insert block below with correct type and position", () => {
    const editor = createEditor();
    expect(insertBelow(editor, editor.state.getBlock("block1")!, "heading")).toBe(true);
    const children = editor.state.getRootBlock().children;
    expect(children.length).toBe(4);
    expect(children[1].type).toBe("heading");
    expect(children[1].data.level).toBe("h1");
    expect(children[1].data.parent).toBe("root");
  });

  it("should not insert when definition missing", () => {
    const editor = createEditor();
    expect(insertBelow(editor, editor.state.getBlock("block1")!, "image" as never)).toBe(false);
    expect(editor.state.getRootBlock().children.length).toBe(3);
  });
});

describe("block convert changes (by type definition)", () => {
  it("should convert heading to text and remove level", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block2")!;
    const changes = createConvertChanges({ editor, state }, "text");
    expect(changes).toBeTruthy();
    editor.state.apply(changes!, { autoCaret: false });
    const next = editor.state.getBlock("block2")!;
    expect(next.type).toBe("text");
    expect(next.data.level).toBeUndefined();
  });

  it("should convert text to heading with merge level", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    const changes = createConvertChanges({ editor, state }, "heading", { level: "h2" });
    expect(changes).toBeTruthy();
    editor.state.apply(changes!, { autoCaret: false });
    const next = editor.state.getBlock("block1")!;
    expect(next.type).toBe("heading");
    expect(next.data.level).toBe("h2");
  });

  it("should convert text to ordered list and fill default start", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    const changes = createConvertChanges({ editor, state }, "ordered");
    expect(changes).toBeTruthy();
    editor.state.apply(changes!, { autoCaret: false });
    const next = editor.state.getBlock("block1")!;
    expect(next.type).toBe("ordered");
    expect(next.data.start).toBe(-1);
  });

  it("should convert code block to text and remove language", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    editor.state.apply(createConvertChanges({ editor, state }, "code", { language: "js" })!, {
      autoCaret: false,
    });
    const code = editor.state.getBlock("block1")!;
    expect(code.data.language).toBe("js");
    const changes = createConvertChanges({ editor, state: code }, "text");
    editor.state.apply(changes!, { autoCaret: false });
    const next = editor.state.getBlock("block1")!;
    expect(next.type).toBe("text");
    expect(next.data.language).toBeUndefined();
  });

  it("should return null when target definition is missing", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(createConvertChanges({ editor, state }, "image" as never)).toBeNull();
  });

  it("should wrap block into a new quote container in place", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block2")!;
    const changes = wrapIntoQuote({ editor, state });
    expect(changes).toBeTruthy();
    editor.state.apply(changes!, { autoCaret: false });
    const root = editor.state.getRootBlock();
    // 包裹而非新增: 根节点子块数量不变, 原位置换成引用容器
    expect(root.children.length).toBe(3);
    const quote = root.children[1];
    expect(quote.type).toBe("quote");
    expect(quote.children.length).toBe(1);
    expect(quote.children[0].id).toBe("block2");
    expect(quote.children[0].type).toBe("heading");
  });
});
