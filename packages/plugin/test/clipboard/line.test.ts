import { Delta } from "@block-kit/delta";

import { AlignPlugin } from "../../src/align";
import { ALIGN_KEY } from "../../src/align/types";
import { BulletListPlugin } from "../../src/bullet-list";
import { LIST_TYPE_KEY } from "../../src/bullet-list/types";
import { HEADING_KEY } from "../../src/heading/types";
import { HeadingPlugin } from "../../src/heading";
import { INDENT_LEVEL_KEY } from "../../src/indent/types";
import { IndentPlugin } from "../../src/indent";
import { LINE_HEIGHT_KEY } from "../../src/line-height/types";
import { LineHeightPlugin } from "../../src/line-height";
import { LIST_START_KEY } from "../../src/order-list/types";
import { OrderListPlugin } from "../../src/order-list";
import { QUOTE_KEY } from "../../src/quote/types";
import { QuotePlugin } from "../../src/quote";
import {
  createEditor,
  expectSubset,
  getLineAttributes,
  htmlToDelta,
  roundTrip,
  serializeToHTML,
} from "./utils";

/** 构造带行级插件的编辑器 */
const createLineEditor = () =>
  createEditor(new Delta().insert("x").insertEOL(), [
    e => new HeadingPlugin(e),
    e => new AlignPlugin(e),
    e => new LineHeightPlugin(e),
    e => new IndentPlugin(e),
    e => new QuotePlugin(e),
    e => new BulletListPlugin(e),
    e => new OrderListPlugin(e),
  ]);

describe("clipboard line marks", () => {
  it("round trips heading h1/h2/h3", () => {
    const editor = createLineEditor();
    const delta = new Delta()
      .insert("A")
      .insertEOL({ [HEADING_KEY]: "h1" })
      .insert("B")
      .insertEOL({ [HEADING_KEY]: "h2" })
      .insert("C")
      .insertEOL({ [HEADING_KEY]: "h3" });
    const html = serializeToHTML(editor, delta);
    expect(html).toContain("<h1");
    expect(html).toContain("<h2");
    expect(html).toContain("<h3");
    const res = roundTrip(editor, delta);
    expect(getLineAttributes(res, 0)[HEADING_KEY]).toBe("h1");
    expect(getLineAttributes(res, 1)[HEADING_KEY]).toBe("h2");
    expect(getLineAttributes(res, 2)[HEADING_KEY]).toBe("h3");
  });

  it("drops h4 on deserialize", () => {
    const editor = createLineEditor();
    const res = htmlToDelta(editor, `<h4>Title</h4>`);
    expect(getLineAttributes(res, 0)[HEADING_KEY]).toBeUndefined();
  });

  it("round trips align / line-height / indent", () => {
    const editor = createLineEditor();
    const delta = new Delta()
      .insert("text")
      .insertEOL({
        [ALIGN_KEY]: "center",
        [LINE_HEIGHT_KEY]: "2",
        [INDENT_LEVEL_KEY]: "2",
      });
    const res = roundTrip(editor, delta);
    expectSubset(getLineAttributes(res, 0), {
      [ALIGN_KEY]: "center",
      [LINE_HEIGHT_KEY]: "2",
      [INDENT_LEVEL_KEY]: "2",
    });
  });

  it("deserializes external text-align style", () => {
    const editor = createLineEditor();
    const res = htmlToDelta(editor, `<div style="text-align: right">right</div>`);
    expect(getLineAttributes(res, 0)[ALIGN_KEY]).toBe("right");
  });

  it("round trips quote", () => {
    const editor = createLineEditor();
    const delta = new Delta().insert("quote").insertEOL({ [QUOTE_KEY]: "true" });
    const html = serializeToHTML(editor, delta);
    expect(html).toContain("<blockquote");
    const res = roundTrip(editor, delta);
    expect(getLineAttributes(res, 0)[QUOTE_KEY]).toBe("true");
  });

  it("round trips bullet list without indent", () => {
    const editor = createLineEditor();
    const delta = new Delta()
      .insert("a")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("b")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" });
    const html = serializeToHTML(editor, delta);
    // 两个相邻列表行应合并为同一 <ul>
    expect((html.match(/<ul/g) || []).length).toBe(1);
    expect((html.match(/<li/g) || []).length).toBe(2);
    const res = roundTrip(editor, delta);
    expect(getLineAttributes(res, 0)[LIST_TYPE_KEY]).toBe("bullet");
    expect(getLineAttributes(res, 1)[LIST_TYPE_KEY]).toBe("bullet");
  });

  it("round trips nested bullet list with indent", () => {
    const editor = createLineEditor();
    const delta = new Delta()
      .insert("a")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("b")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet", [INDENT_LEVEL_KEY]: "1" });
    const html = serializeToHTML(editor, delta);
    // 嵌套列表应产生两层 ul
    expect((html.match(/<ul/g) || []).length).toBe(2);
    const res = roundTrip(editor, delta);
    expect(getLineAttributes(res, 1)[INDENT_LEVEL_KEY]).toBe("1");
  });

  it("round trips order list with start", () => {
    const editor = createLineEditor();
    const delta = new Delta()
      .insert("a")
      .insertEOL({ [LIST_TYPE_KEY]: "order", [LIST_START_KEY]: "3" })
      .insert("b")
      .insertEOL({ [LIST_TYPE_KEY]: "order", [LIST_START_KEY]: "4" });
    const html = serializeToHTML(editor, delta);
    expect((html.match(/<ol/g) || []).length).toBe(1);
    expect(html).toContain('start="3"');
    const res = roundTrip(editor, delta);
    expect(getLineAttributes(res, 0)[LIST_START_KEY]).toBe("3");
    expect(getLineAttributes(res, 1)[LIST_START_KEY]).toBe("4");
  });

  it("deserializes external ul/ol", () => {
    const editor = createLineEditor();
    const res = htmlToDelta(
      editor,
      `<ul><li>one</li><li>two<ul><li>child</li></ul></li></ul>`
    );
    expect(getLineAttributes(res, 0)[LIST_TYPE_KEY]).toBe("bullet");
    expect(getLineAttributes(res, 1)[LIST_TYPE_KEY]).toBe("bullet");
    expect(getLineAttributes(res, 2)[LIST_TYPE_KEY]).toBe("bullet");
    expect(getLineAttributes(res, 2)[INDENT_LEVEL_KEY]).toBe("1");
  });
});
