import { Delta } from "@block-kit/delta";

import { Entry } from "../../src/selection/modules/entry";
import { Range } from "../../src/selection/modules/range";
import { POINT_TYPE } from "../../src/selection/utils/constant";
import { createClipboardEvent, createEditor, getRootChildren, getText } from "./utils";

/**
 * 构造折叠选区
 * @param id 块 id
 * @param offset 光标位置
 */
const collapsed = (id: string, offset: number) => {
  return new Range([Entry.create(id, POINT_TYPE.TEXT, offset, 0)]);
};

describe("clipboard paste", () => {
  it("should insert single line at caret without creating block", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block1", 2));
    const event = createClipboardEvent({ "text/plain": "XX" });
    editor.clipboard.paste(event);
    expect(getRootChildren(editor)).toEqual([
      { type: "text", text: "HeXXllo" },
      { type: "text", text: "World" },
    ]);
  });

  it("should append multi line at block end", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block1", 5));
    const event = createClipboardEvent({ "text/plain": "E1\nE2" });
    editor.clipboard.paste(event);
    expect(getRootChildren(editor)).toEqual([
      { type: "text", text: "HelloE1" },
      { type: "text", text: "E2" },
      { type: "text", text: "World" },
    ]);
  });

  it("should split block when pasting multi line in middle", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block1", 2));
    const event = createClipboardEvent({ "text/plain": "AAA\nBBB\nCCC" });
    editor.clipboard.paste(event);
    expect(getRootChildren(editor)).toEqual([
      { type: "text", text: "HeAAA" },
      { type: "text", text: "BBB" },
      { type: "text", text: "CCC" },
      { type: "text", text: "llo" },
      { type: "text", text: "World" },
    ]);
  });

  it("should replace selection when pasting over full block", () => {
    const editor = createEditor();
    editor.selection.set(new Range([Entry.create("block1", POINT_TYPE.TEXT, 0, 5)]));
    const event = createClipboardEvent({ "text/plain": "REPLACED" });
    editor.clipboard.paste(event);
    expect(getRootChildren(editor)).toEqual([
      { type: "text", text: "REPLACED" },
      { type: "text", text: "World" },
    ]);
  });

  it("should paste structured blocks from TEXT_BLOCK", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block2", 5));
    const blocks = [
      {
        id: "tmp1",
        version: 1,
        data: { parent: "", type: "text", delta: [{ insert: "P1" }], children: [] },
      },
      {
        id: "tmp2",
        version: 1,
        data: { parent: "", type: "text", delta: [{ insert: "P2" }], children: [] },
      },
    ];
    const event = createClipboardEvent({
      "application/x-block-kit-block": JSON.stringify(blocks),
    });
    editor.clipboard.paste(event);
    const children = getRootChildren(editor);
    expect(children[0]).toEqual({ type: "text", text: "Hello" });
    expect(children[1]).toEqual({ type: "text", text: "WorldP1" });
    expect(children[2]).toEqual({ type: "text", text: "P2" });
  });

  it("should paste html paragraph into current block", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block1", 5));
    const event = createClipboardEvent({ "text/html": "<p>HTML</p>" });
    editor.clipboard.paste(event);
    expect(getRootChildren(editor)).toEqual([
      { type: "text", text: "HelloHTML" },
      { type: "text", text: "World" },
    ]);
  });

  it("should keep block state consistent after paste", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block1", 2));
    const event = createClipboardEvent({ "text/plain": "A\nB" });
    editor.clipboard.paste(event);
    const root = editor.state.getRootBlock();
    for (const child of root.children) {
      expect(child.data.parent).toBe(root.id);
      expect(root.data.children).toContain(child.id);
    }
    expect(getText(editor.state.getBlock("block1")!.data.delta)).toBe("HeA");
  });

  it("should ignore paste in readonly mode", () => {
    const editor = createEditor();
    editor.state.set("READONLY", true);
    editor.selection.set(collapsed("block1", 2));
    const event = createClipboardEvent({ "text/plain": "XX" });
    editor.clipboard.paste(event);
    expect(getRootChildren(editor)).toEqual([
      { type: "text", text: "Hello" },
      { type: "text", text: "World" },
    ]);
  });

  it("should support delta slice for tail content", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    const tail = new Delta(state.data.delta).slice(2, state.length);
    expect(getText(tail.ops)).toBe("llo");
  });
});

describe("clipboard paste structured content", () => {
  it("should keep single text block inline from TEXT_BLOCK", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block1", 5));
    const blocks = [
      {
        id: "tmp1",
        version: 1,
        data: { parent: "", type: "text", delta: [{ insert: "单块" }], children: [] },
      },
    ];
    const event = createClipboardEvent({
      "application/x-block-kit-block": JSON.stringify(blocks),
    });
    editor.clipboard.paste(event);
    const root = editor.state.getRootBlock();
    // 单块纯文本按内联处理, 与飞书行为一致
    expect(root.children.length).toBe(2);
    expect(getText(editor.state.getBlock("block1")!.data.delta)).toBe("Hello单块");
  });

  it("should still inline single line plain text", () => {
    const editor = createEditor();
    editor.selection.set(collapsed("block1", 5));
    const event = createClipboardEvent({ "text/plain": "XYZ" });
    editor.clipboard.paste(event);
    expect(getText(editor.state.getBlock("block1")!.data.delta)).toBe("HelloXYZ");
    expect(editor.state.getRootBlock().children.length).toBe(2);
  });
});
