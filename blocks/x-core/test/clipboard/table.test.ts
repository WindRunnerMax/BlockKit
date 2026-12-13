import { BlockEditor } from "../../src/editor";
import { Entry } from "../../src/selection/modules/entry";
import { Range } from "../../src/selection/modules/range";
import { POINT_TYPE } from "../../src/selection/utils/constant";
import { createClipboardEvent, getText } from "./utils";

/**
 * 构造包含表格的编辑器数据
 */
const getTableBlocks = () => ({
  "root": {
    id: "root",
    version: 1,
    data: { type: "ROOT", children: ["para1", "table1", "para2"], parent: "" },
  },
  "para1": {
    id: "para1",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "Before" }], parent: "root" },
  },
  "table1": {
    id: "table1",
    version: 1,
    data: {
      type: "table",
      parent: "root",
      children: ["cell1", "cell2"],
      size: [1, 2],
      config: [],
    },
  },
  "cell1": {
    id: "cell1",
    version: 1,
    data: { type: "table-cell", parent: "table1", children: ["cell1-text"] },
  },
  "cell1-text": {
    id: "cell1-text",
    version: 1,
    data: { type: "text", parent: "cell1", children: [], delta: [{ insert: "A1" }] },
  },
  "cell2": {
    id: "cell2",
    version: 1,
    data: { type: "table-cell", parent: "table1", children: ["cell2-text"] },
  },
  "cell2-text": {
    id: "cell2-text",
    version: 1,
    data: { type: "text", parent: "cell2", children: [], delta: [{ insert: "B1" }] },
  },
  "para2": {
    id: "para2",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "After" }], parent: "root" },
  },
});

describe("clipboard table", () => {
  it("should keep table structure when copying block selection", () => {
    const editor = new BlockEditor({ initial: getTableBlocks() as never });
    editor.selection.set(new Range([Entry.create("table1", POINT_TYPE.BLOCK)]));
    const blocks = editor.lookup.getFragment(editor.selection.get()!);
    expect(blocks).toBeTruthy();
    expect(blocks!.map(block => block.data.type).sort()).toEqual([
      "table",
      "table-cell",
      "table-cell",
      "text",
      "text",
    ]);
  });

  it("should keep table structure when pasting into text block middle", () => {
    const editor = new BlockEditor({ initial: getTableBlocks() as never });
    editor.selection.set(new Range([Entry.create("table1", POINT_TYPE.BLOCK)]));
    const copied = editor.lookup.getFragment(editor.selection.get()!)!;
    editor.selection.set(new Range([Entry.create("para1", POINT_TYPE.TEXT, 3, 0)]));
    const event = createClipboardEvent({
      "application/x-block-kit-block": JSON.stringify(copied),
    });
    editor.clipboard.paste(event);
    const root = editor.state.getRootBlock();
    const table = root.children.find(child => child.data.type === "table" && child.id !== "table1");
    expect(table).toBeTruthy();
    expect(table!.children.length).toBe(2);
    for (const cellId of table!.data.children) {
      const cell = editor.state.getBlock(cellId);
      expect(cell).toBeTruthy();
      expect(cell!.data.parent).toBe(table!.id);
      for (const textId of cell!.data.children) {
        const text = editor.state.getBlock(textId);
        expect(text).toBeTruthy();
        expect(text!.data.parent).toBe(cell!.id);
      }
    }
    expect(getText(editor.state.getBlock("para1")!.data.delta)).toBe("Before");
    const texts = table!.children.map(cell =>
      getText(editor.state.getBlock(cell.data.children[0])!.data.delta)
    );
    expect(texts).toEqual(["A1", "B1"]);
  });

  it("should replace block when pasting over table block selection", () => {
    const editor = new BlockEditor({ initial: getTableBlocks() as never });
    editor.selection.set(new Range([Entry.create("table1", POINT_TYPE.BLOCK)]));
    const copied = editor.lookup.getFragment(editor.selection.get()!)!;
    const event = createClipboardEvent({
      "application/x-block-kit-block": JSON.stringify(copied),
    });
    editor.clipboard.paste(event);
    const root = editor.state.getRootBlock();
    expect(root.children.filter(child => child.data.type === "table").length).toBe(1);
    expect(root.children.some(child => child.id === "table1")).toBe(false);
  });
});
