import { BlockEditor } from "@block-kit/x-core";

import {
  canConvertTo,
  convertBlock,
  convertToText,
  deleteBlock,
  getConvertibleKeys,
  insertBelow,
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
    expect(convertToText(editor, state)).toBe(true);
    const next = editor.state.getBlock("block2")!;
    expect(next.type).toBe("text");
    expect(next.data.level).toBeUndefined();
  });

  it("should not convert text block", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(convertToText(editor, state)).toBe(false);
  });

  it("should convert to heading with level", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(convertBlock(editor, state, "heading", { level: "h2" })).toBe(true);
    const next = editor.state.getBlock("block1")!;
    expect(next.type).toBe("heading");
    expect(next.data.level).toBe("h2");
  });

  it("should only list convertible targets by definition fields", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    expect(getConvertibleKeys(state)).toEqual(["text", "heading"].filter(k => k !== "text"));
    expect(canConvertTo(state, "heading")).toBe(true);
    expect(canConvertTo(state, "table")).toBe(false);
  });

  it("should not convert when definition is missing", () => {
    const editor = new BlockEditor({ initial: getBlocks() as never });
    const state = editor.state.getBlock("block2")!;
    expect(convertToText(editor, state)).toBe(false);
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

  it("should reuse empty block as conversion on insertBelow", () => {
    const editor = new BlockEditor({
      initial: {
        root: {
          id: "root",
          version: 1,
          data: { type: "ROOT", children: ["empty1"], parent: "" },
        },
        empty1: {
          id: "empty1",
          version: 1,
          data: { type: "text", children: [], delta: [], parent: "root" },
        },
      } as never,
    });
    BlockConvert.register(editor, "text", { type: "text", delta: [] });
    BlockConvert.register(editor, "heading", { type: "heading", level: "h1", delta: [] });
    const state = editor.state.getBlock("empty1")!;
    expect(insertBelow(editor, state, "heading")).toBe(true);
    const blocks = editor.state.getRootBlock().children;
    // 空块复用: 不新增块, 直接转换类型
    expect(blocks.map(b => b.type)).toEqual(["heading"]);
  });

  it("should keep one block when converting empty line then inserting again", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block3")!;
    state.data.delta = [];
    state.length = 0;
    expect(insertBelow(editor, state, "heading")).toBe(true);
    const blocks = editor.state.getRootBlock().children;
    expect(blocks.length).toBe(3);
    expect(blocks[2].type).toBe("heading");
  });
});
