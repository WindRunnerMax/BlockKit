import type { Block } from "@block-kit/x-json";

import { TEXT_BLOCK } from "../../src/clipboard/types";
import { deserializeHTML, deserializePlainText } from "../../src/clipboard/utils/deserialize";
import { getFragmentText, serializeHTML } from "../../src/clipboard/utils/dom";
import { serializeBlocks } from "../../src/clipboard/utils/serialize";
import { createEditor, getText } from "./utils";

/**
 * 构建 Block 数据
 */
const createBlock = (id: string, text: string, parent = ""): Block => ({
  id,
  version: 1,
  data: {
    parent,
    type: "text",
    delta: text ? [{ insert: text }] : [],
    children: [],
  },
});

describe("clipboard serialize", () => {
  it("should serialize text block to paragraph", () => {
    const editor = createEditor();
    const blocks = [createBlock("block1", "Hello")];
    const fragment = serializeBlocks(editor, blocks);
    expect(serializeHTML(fragment)).toBe("<p>Hello</p>");
  });

  it("should serialize multiple blocks", () => {
    const editor = createEditor();
    const blocks = [createBlock("block1", "Hello"), createBlock("block2", "World")];
    const fragment = serializeBlocks(editor, blocks);
    expect(serializeHTML(fragment)).toBe("<p>Hello</p><p>World</p>");
  });

  it("should extract plain text with newline between blocks", () => {
    const editor = createEditor();
    const blocks = [createBlock("block1", "Hello"), createBlock("block2", "World")];
    const fragment = serializeBlocks(editor, blocks);
    expect(getFragmentText(fragment)).toBe("Hello\nWorld");
  });

  it("should fallback to text when block state missing", () => {
    const editor = createEditor();
    const blocks = [createBlock("unknown", "Fallback")];
    const fragment = serializeBlocks(editor, blocks);
    expect(serializeHTML(fragment)).toBe("<p>Fallback</p>");
  });
});

describe("clipboard deserialize", () => {
  it("should deserialize paragraph to text block", () => {
    const editor = createEditor();
    const blocks = deserializeHTML(editor, "<p>Hello</p>");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].data.type).toBe("text");
    expect(getText(blocks[0].data.delta)).toBe("Hello");
  });

  it("should deserialize multiple paragraphs", () => {
    const editor = createEditor();
    const blocks = deserializeHTML(editor, "<p>A</p><p>B</p>");
    expect(blocks).toHaveLength(2);
    expect(blocks.map(block => getText(block.data.delta))).toEqual(["A", "B"]);
  });

  it("should deserialize plain text lines", () => {
    const blocks = deserializePlainText("A\nB\nC");
    expect(blocks).toHaveLength(3);
    expect(blocks.map(block => getText(block.data.delta))).toEqual(["A", "B", "C"]);
  });

  it("should round trip through html", () => {
    const editor = createEditor();
    const source = [createBlock("block1", "Hello"), createBlock("block2", "World")];
    const html = serializeHTML(serializeBlocks(editor, source));
    const blocks = deserializeHTML(editor, html);
    expect(blocks.map(block => getText(block.data.delta))).toEqual(["Hello", "World"]);
  });

  it("should expose TEXT_BLOCK mime", () => {
    expect(TEXT_BLOCK).toBe("application/x-block-kit-block");
  });
});
