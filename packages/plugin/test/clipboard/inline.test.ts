import { Delta } from "@block-kit/delta";

import { BoldPlugin } from "../../src/bold";
import { BOLD_KEY } from "../../src/bold/types";
import { HEADING_KEY } from "../../src/heading/types";
import { HeadingPlugin } from "../../src/heading";
import { createEditor, htmlToDelta, roundTrip, serializeToHTML } from "./utils";

/** 构造带基础插件编辑器 */
const createEditorWithBold = () =>
  createEditor(new Delta().insert("x").insertEOL(), [
    () => new BoldPlugin(),
    e => new HeadingPlugin(e),
  ]);

describe("clipboard inline fragment", () => {
  it("serializes inline selection without block wrapper", () => {
    const editor = createEditorWithBold();
    // 行内选区: 无尾 EOL
    const delta = new Delta().insert("1", { [BOLD_KEY]: "true" }).insert("2");
    const html = serializeToHTML(editor, delta);
    // 不包 <p>, 直接内联输出
    expect(html).toBe(`<strong>1</strong>2`);
  });

  it("inline selection round trip keeps no EOL", () => {
    const editor = createEditorWithBold();
    const delta = new Delta().insert("1", { [BOLD_KEY]: "true" }).insert("2");
    const res = roundTrip(editor, delta);
    // 不应补出回车
    expect(res.ops.some(op => op.insert === "\n")).toBe(false);
    // 文本与加粗保留
    expect(res.ops[0].insert).toBe("1");
    expect((res.ops[0].attributes || {})[BOLD_KEY]).toBe("true");
    expect(res.ops[1].insert).toBe("2");
  });

  it("full line still keeps paragraph and EOL", () => {
    const editor = createEditorWithBold();
    const delta = new Delta().insert("Hello", { [BOLD_KEY]: "true" }).insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toBe(`<p><strong>Hello</strong></p>`);
    const res = roundTrip(editor, delta);
    expect(res.ops.some(op => op.insert === "\n")).toBe(true);
  });

  it("multi line keeps line breaks", () => {
    const editor = createEditorWithBold();
    const delta = new Delta()
      .insert("A")
      .insertEOL({ [HEADING_KEY]: "h1" })
      .insert("B")
      .insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toContain("<h1");
    const res = htmlToDelta(editor, html);
    const eolCount = res.ops.filter(op => op.insert === "\n").length;
    expect(eolCount).toBe(2);
  });
});
