import { BlockEditor } from "@block-kit/x-core";

import { TableXPlugin } from "../../src/table";
import { deserializeTable, serializeTable } from "../../src/table/utils/clipboard";
import { parseTable } from "../../src/table/utils/parse";

/**
 * 构造包含表格的编辑器数据
 */
const getBlocks = () => ({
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
      config: [{}, {}],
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

/**
 * 创建带表格插件的编辑器
 */
const createEditor = () => {
  const editor = new BlockEditor({ initial: getBlocks() as never });
  editor.plugin.register([new TableXPlugin(editor)]);
  return editor;
};

describe("table parseTable", () => {
  it("should parse simple table", () => {
    const doc = new DOMParser().parseFromString(
      "<table><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></table>",
      "text/html"
    );
    const result = parseTable(doc.querySelector("table")!);
    expect(result.size).toEqual([2, 2]);
    expect(result.texts).toEqual(["A", "B", "C", "D"]);
    expect(result.config).toEqual([{}, {}, {}, {}]);
  });

  it("should parse colspan", () => {
    const doc = new DOMParser().parseFromString(
      '<table><tr><td colspan="2">A</td></tr><tr><td>B</td><td>C</td></tr></table>',
      "text/html"
    );
    const result = parseTable(doc.querySelector("table")!);
    expect(result.size).toEqual([2, 2]);
    expect(result.texts).toEqual(["A", "", "B", "C"]);
    expect(result.config[0]).toEqual({ colSpan: 2 });
  });

  it("should parse rowspan", () => {
    const doc = new DOMParser().parseFromString(
      '<table><tr><td rowspan="2">A</td><td>B</td></tr><tr><td>C</td></tr></table>',
      "text/html"
    );
    const result = parseTable(doc.querySelector("table")!);
    expect(result.size).toEqual([2, 2]);
    expect(result.texts).toEqual(["A", "B", "", "C"]);
    expect(result.config[0]).toEqual({ rowSpan: 2 });
  });

  it("should parse width attribute", () => {
    const doc = new DOMParser().parseFromString(
      '<table><tr><td width="120">A</td></tr></table>',
      "text/html"
    );
    const result = parseTable(doc.querySelector("table")!);
    expect(result.config[0]).toEqual({ width: 120 });
  });

  it("should parse th as cell", () => {
    const doc = new DOMParser().parseFromString("<table><tr><th>H</th></tr></table>", "text/html");
    const result = parseTable(doc.querySelector("table")!);
    expect(result.texts).toEqual(["H"]);
  });
});

describe("table serialize", () => {
  it("should serialize table to html", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("table1")!;
    const fragment = document.createDocumentFragment();
    serializeTable({ state, html: fragment });
    const html = document.createElement("div");
    html.appendChild(fragment);
    expect(html.innerHTML).toBe("<table><tbody><tr><td>A1</td><td>B1</td></tr></tbody></table>");
  });

  it("should serialize colspan and width", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("table1")!;
    state.data.config = [{ colSpan: 2, width: 150 }, {}];
    state.data.size = [1, 2];
    const fragment = document.createDocumentFragment();
    serializeTable({ state, html: fragment });
    const html = document.createElement("div");
    html.appendChild(fragment);
    expect(html.innerHTML).toContain('colspan="2"');
    expect(html.innerHTML).toContain('width="150"');
  });
});

describe("table deserialize", () => {
  it("should deserialize table html to block list", () => {
    const doc = new DOMParser().parseFromString(
      "<table><tr><td>A</td><td>B</td></tr></table>",
      "text/html"
    );
    const blocks: never[] = [];
    const result = deserializeTable({ html: doc.querySelector("table")!, parent: null, blocks });
    expect(result).toBe(true);
    expect(blocks.map(block => block.data.type)).toEqual([
      "table",
      "table-cell",
      "text",
      "table-cell",
      "text",
    ]);
    const table = blocks[0];
    expect(table.data.size).toEqual([1, 2]);
    expect(table.data.children).toHaveLength(2);
  });

  it("should ignore non-table node", () => {
    const doc = new DOMParser().parseFromString("<p>text</p>", "text/html");
    const blocks: never[] = [];
    const result = deserializeTable({ html: doc.querySelector("p")!, parent: null, blocks });
    expect(result).toBe(false);
    expect(blocks).toHaveLength(0);
  });

  it("should keep parent and children references consistent", () => {
    const doc = new DOMParser().parseFromString(
      "<table><tr><td>A</td><td>B</td></tr></table>",
      "text/html"
    );
    const blocks: never[] = [];
    deserializeTable({ html: doc.querySelector("table")!, parent: null, blocks });
    const table = blocks[0];
    for (const cellId of table.data.children) {
      const cell = blocks.find(block => block.id === cellId)!;
      expect(cell.data.parent).toBe(table.id);
      expect(cell.data.children).toHaveLength(1);
      const text = blocks.find(block => block.id === cell.data.children[0])!;
      expect(text.data.parent).toBe(cell.id);
    }
  });
});

describe("table plugin hooks", () => {
  it("should only handle table block in serialize", () => {
    const editor = createEditor();
    const plugin = new TableXPlugin(editor);
    const textState = editor.state.getBlock("para1")!;
    const fragment = document.createDocumentFragment();
    expect(plugin.serialize({ state: textState, html: fragment })).toBe(false);
    expect(fragment.childNodes).toHaveLength(0);
  });

  it("should handle table block in serialize", () => {
    const editor = createEditor();
    const plugin = new TableXPlugin(editor);
    const tableState = editor.state.getBlock("table1")!;
    const fragment = document.createDocumentFragment();
    expect(plugin.serialize({ state: tableState, html: fragment })).toBe(true);
    expect(fragment.childNodes).toHaveLength(1);
  });

  it("should deserialize table node via plugin", () => {
    const editor = createEditor();
    const plugin = new TableXPlugin(editor);
    const doc = new DOMParser().parseFromString("<table><tr><td>X</td></tr></table>", "text/html");
    const blocks: never[] = [];
    const result = plugin.deserialize({
      html: doc.querySelector("table")!,
      parent: null,
      blocks,
    });
    expect(result).toBe(true);
    expect(blocks[0].data.type).toBe("table");
  });

  it("should round trip table through html", () => {
    const editor = createEditor();
    const plugin = new TableXPlugin(editor);
    const tableState = editor.state.getBlock("table1")!;
    const fragment = document.createDocumentFragment();
    plugin.serialize({ state: tableState, html: fragment });
    const wrapper = document.createElement("div");
    wrapper.appendChild(fragment);
    const doc = new DOMParser().parseFromString(wrapper.innerHTML, "text/html");
    const blocks: never[] = [];
    plugin.deserialize({ html: doc.querySelector("table")!, parent: null, blocks });
    const table = blocks[0];
    expect(table.data.size).toEqual([1, 2]);
    const texts = table.data.children.map(cellId => {
      const cell = blocks.find(block => block.id === cellId)!;
      const text = blocks.find(block => block.id === cell.data.children[0])!;
      return text.data.delta!.map(op => op.insert).join("");
    });
    expect(texts).toEqual(["A1", "B1"]);
  });
});
