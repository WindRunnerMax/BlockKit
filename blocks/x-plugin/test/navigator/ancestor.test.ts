import { BlockEditor } from "@block-kit/x-core";

import { BlockConvert } from "../../src/shared/modules/block-convert";
import { canInsertTo, getAncestorStates } from "../../src/shared/utils/block-create";

/**
 * 构造带嵌套结构的编辑器
 * - root
 *   - quote (引用块)
 *     - quote_text (空文本行, 嵌套在 quote 内)
 *   - table (表格)
 *     - cell (表格单元格)
 *       - cell_text (空文本行, 嵌套在 table 内)
 *   - root_text (空文本行, 直接在根节点下)
 */
const createEditor = () => {
  const editor = new BlockEditor({
    initial: {
      root: {
        id: "root",
        version: 1,
        data: { type: "ROOT", children: ["quote", "table", "root_text"], parent: "" },
      },
      quote: {
        id: "quote",
        version: 1,
        data: { type: "quote", children: ["quote_text"], parent: "root" },
      },
      quote_text: {
        id: "quote_text",
        version: 1,
        data: { type: "text", children: [], delta: [], parent: "quote" },
      },
      table: {
        id: "table",
        version: 1,
        data: { type: "table", children: ["cell"], size: [2, 2], parent: "root" },
      },
      cell: {
        id: "cell",
        version: 1,
        data: { type: "table-cell", children: ["cell_text"], parent: "table" },
      },
      cell_text: {
        id: "cell_text",
        version: 1,
        data: { type: "text", children: [], delta: [], parent: "cell" },
      },
      root_text: {
        id: "root_text",
        version: 1,
        data: { type: "text", children: [], delta: [], parent: "root" },
      },
    } as never,
  });
  BlockConvert.register(editor, "text", { type: "text", delta: [] });
  BlockConvert.register(editor, "quote", { type: "quote" });
  BlockConvert.register(editor, "code", { type: "code", language: null, delta: [] });
  BlockConvert.register(editor, "table", { type: "table", size: [2, 2], config: [] });
  return editor;
};

const typesOf = (id: string, editor: BlockEditor) =>
  getAncestorStates(editor.state.getBlock(id)!).map(state => state.type);

describe("getAncestorStates hook", () => {
  it("should walk parent chain from nearest to root, excluding self", () => {
    const editor = createEditor();
    expect(typesOf("root_text", editor)).toEqual(["ROOT"]);
    expect(typesOf("quote_text", editor)).toEqual(["quote", "ROOT"]);
    expect(typesOf("cell_text", editor)).toEqual(["table-cell", "table", "ROOT"]);
  });

  it("should return empty for the root block", () => {
    const editor = createEditor();
    expect(typesOf("root", editor)).toEqual([]);
  });
});

describe("canInsertTo with ancestor chain", () => {
  const editor = createEditor();

  it("should allow all structural blocks directly under root", () => {
    const parent = editor.state.getBlock("root")!;
    const ancestors = getAncestorStates(parent);
    expect(canInsertTo(editor, parent.id, "code", ancestors)).toBe(true);
    expect(canInsertTo(editor, parent.id, "table", ancestors)).toBe(true);
  });

  it("should forbid code block and table inside quote", () => {
    const state = editor.state.getBlock("quote_text")!;
    const parent = state.parent!;
    const ancestors = getAncestorStates(state);
    expect(ancestors.map(s => s.type)).toContain("quote");
    expect(canInsertTo(editor, parent.id, "code", ancestors)).toBe(false);
    expect(canInsertTo(editor, parent.id, "table", ancestors)).toBe(false);
  });

  it("should forbid table inside table (cell)", () => {
    const state = editor.state.getBlock("cell_text")!;
    const parent = state.parent!;
    const ancestors = getAncestorStates(state);
    expect(canInsertTo(editor, parent.id, "table", ancestors)).toBe(false);
  });

  it("should fall back to live traversal when ancestors not provided", () => {
    const state = editor.state.getBlock("quote_text")!;
    const parent = state.parent!;
    // 不传 ancestors 时 canInsertTo 内部现场遍历, 结果一致
    expect(canInsertTo(editor, parent.id, "code")).toBe(false);
    expect(canInsertTo(editor, parent.id, "table")).toBe(false);
  });
});
