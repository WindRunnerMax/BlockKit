import { BlockEditor } from "@block-kit/x-core";

import {
  canConvertTo,
  canConvertToText,
  canMoveDown,
  canMoveUp,
  convertBlock,
  convertToText,
  deleteBlock,
  insertBelow,
  moveBlockDown,
  moveBlockUp,
} from "../../src/navigator/modules/actions";
import { BlockConvert } from "../../src/shared/modules/block-convert";

/**
 * 构造测试用编辑器数据
 */
const getBlocks = () => ({
  root: {
    id: "root",
    version: 1,
    data: { type: "ROOT", children: ["block1", "block2", "block3"], parent: "" },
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
 * 创建编辑器实例并注册文本/标题转换定义
 */
const createEditor = () => {
  const editor = new BlockEditor({ initial: getBlocks() as never });
  BlockConvert.register(editor, "text", { type: "text", delta: [] });
  BlockConvert.register(editor, "heading", { type: "heading", level: "h1", delta: [] });
  return editor;
};

describe("navigator actions", () => {
  it("should report move boundaries", () => {
    const editor = createEditor();
    expect(canMoveUp(editor.state.getBlock("block1")!)).toBe(false);
    expect(canMoveDown(editor.state.getBlock("block1")!)).toBe(true);
    expect(canMoveUp(editor.state.getBlock("block2")!)).toBe(true);
    expect(canMoveDown(editor.state.getBlock("block3")!)).toBe(false);
  });

  it("should move block up", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block2")!;
    expect(moveBlockUp(editor, state)).toBe(true);
    expect(editor.state.getRootBlock().data.children).toEqual(["block2", "block1", "block3"]);
  });

  it("should move block down", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block2")!;
    expect(moveBlockDown(editor, state)).toBe(true);
    expect(editor.state.getRootBlock().data.children).toEqual(["block1", "block3", "block2"]);
  });

  it("should not move block at boundary", () => {
    const editor = createEditor();
    expect(moveBlockUp(editor, editor.state.getBlock("block1")!)).toBe(false);
    expect(moveBlockDown(editor, editor.state.getBlock("block3")!)).toBe(false);
    expect(editor.state.getRootBlock().data.children).toEqual(["block1", "block2", "block3"]);
  });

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

  it("should convert heading to text", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block2")!;
    expect(canConvertToText(state)).toBe(true);
    expect(convertToText(editor, state)).toBe(true);
    const next = editor.state.getBlock("block2")!;
    expect(next.type).toBe("text");
    expect(next.data.level).toBeUndefined();
  });

  it("should not convert text block", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(canConvertToText(state)).toBe(false);
    expect(convertToText(editor, state)).toBe(false);
  });

  it("should not convert when definition is missing", () => {
    const editor = new BlockEditor({ initial: getBlocks() as never });
    const state = editor.state.getBlock("block2")!;
    expect(canConvertToText(state)).toBe(false);
    expect(convertToText(editor, state)).toBe(false);
  });
});

describe("navigator convert/insert actions", () => {
  it("should convert to heading with level", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(convertBlock(editor, state, "heading", { level: "h2" })).toBe(true);
    const next = editor.state.getBlock("block1")!;
    expect(next.type).toBe("heading");
    expect(next.data.level).toBe("h2");
  });

  it("should convert heading back to text", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block2")!;
    expect(convertBlock(editor, state, "text")).toBe(true);
    const next = editor.state.getBlock("block2")!;
    expect(next.type).toBe("text");
    expect(next.data.level).toBeUndefined();
  });

  it("should not convert to same type", () => {
    const editor = createEditor();
    expect(convertBlock(editor, editor.state.getBlock("block1")!, "text")).toBe(false);
  });

  it("should report convert availability by definition", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(canConvertTo(state, "heading")).toBe(true);
    expect(canConvertTo(state, "text")).toBe(false);
    expect(canConvertTo(state, "image")).toBe(false);
  });

  it("should insert block below with correct type and position", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(insertBelow(editor, state, "heading")).toBe(true);
    const children = editor.state.getRootBlock().children;
    expect(children.length).toBe(4);
    expect(children[1].type).toBe("heading");
    expect(children[1].data.level).toBe("h1");
    expect(children[1].data.parent).toBe("root");
  });

  it("should not insert when definition missing", () => {
    const editor = createEditor();
    expect(insertBelow(editor, editor.state.getBlock("block1")!, "image")).toBe(false);
    expect(editor.state.getRootBlock().children.length).toBe(3);
  });

  it("should insert multiple block types", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(insertBelow(editor, state, "text")).toBe(true);
    expect(insertBelow(editor, state, "heading")).toBe(true);
    const types = editor.state.getRootBlock().children.map(child => child.type);
    expect(types.filter(type => type === "text")).toHaveLength(3);
    expect(types.filter(type => type === "heading")).toHaveLength(2);
  });
});
