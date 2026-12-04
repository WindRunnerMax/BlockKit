import { Delta } from "@block-kit/delta";

import { BackgroundPlugin } from "../../src/background";
import { BACKGROUND_KEY } from "../../src/background/types";
import { BoldPlugin } from "../../src/bold";
import { BOLD_KEY } from "../../src/bold/types";
import { FontColorPlugin } from "../../src/font-color";
import { FONT_COLOR_KEY } from "../../src/font-color/types";
import { FontSizePlugin } from "../../src/font-size";
import { FONT_SIZE_KEY } from "../../src/font-size/types";
import { ItalicPlugin } from "../../src/italic";
import { ITALIC_KEY } from "../../src/italic/types";
import { LinkPlugin } from "../../src/link";
import { LINK_BLANK_KEY, LINK_KEY } from "../../src/link/types";
import { StrikePlugin } from "../../src/strike";
import { STRIKE_KEY } from "../../src/strike/types";
import { UnderlinePlugin } from "../../src/underline";
import { UNDERLINE_KEY } from "../../src/underline/types";
import {
  createEditor,
  expectSubset,
  htmlToDelta,
  roundTrip,
  serializeToHTML,
} from "./utils";

/** 构造带叶级插件的编辑器 */
const createLeafEditor = () =>
  createEditor(new Delta().insert("x").insertEOL(), [
    () => new BoldPlugin(),
    () => new ItalicPlugin(),
    e => new UnderlinePlugin(e),
    e => new StrikePlugin(e),
    e => new LinkPlugin(e),
    e => new FontColorPlugin(e),
    e => new BackgroundPlugin(e),
    e => new FontSizePlugin(e),
  ]);

describe("clipboard leaf marks", () => {
  it("serializes bold/italic/underline/strike tags", () => {
    const editor = createLeafEditor();
    const delta = new Delta()
      .insert("a", { [BOLD_KEY]: "true" })
      .insert("b", { [ITALIC_KEY]: "true" })
      .insert("c", { [UNDERLINE_KEY]: "true" })
      .insert("d", { [STRIKE_KEY]: "true" })
      .insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toContain("<strong>a</strong>");
    expect(html).toContain("<em>b</em>");
    expect(html).toContain("<u>c</u>");
    expect(html).toContain("<del>d</del>");
  });

  it("round trips bold + italic combination", () => {
    const editor = createLeafEditor();
    const delta = new Delta()
      .insert("combo", { [BOLD_KEY]: "true", [ITALIC_KEY]: "true" })
      .insertEOL();
    const res = roundTrip(editor, delta);
    const op = res.ops[0];
    expect(op.insert).toBe("combo");
    expectSubset(op.attributes || {}, {
      [BOLD_KEY]: "true",
      [ITALIC_KEY]: "true",
    });
  });

  it("serializes link with href and blank", () => {
    const editor = createLeafEditor();
    const delta = new Delta()
      .insert("link", { [LINK_KEY]: "https://a.com", [LINK_BLANK_KEY]: "true" })
      .insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toContain('href="https://a.com"');
    expect(html).toContain('target="_blank"');
  });

  it("deserializes external anchor", () => {
    const editor = createLeafEditor();
    const delta = htmlToDelta(editor, `<div><a href="https://b.com">text</a></div>`);
    expectSubset(delta.ops[0].attributes || {}, { [LINK_KEY]: "https://b.com" });
  });

  it("round trips color / background / font-size", () => {
    const editor = createLeafEditor();
    const delta = new Delta()
      .insert("styled", {
        [FONT_COLOR_KEY]: "rgb(216, 57, 49)",
        [BACKGROUND_KEY]: "rgb(242, 243, 245)",
        [FONT_SIZE_KEY]: "20",
      })
      .insertEOL();
    const res = roundTrip(editor, delta);
    const attrs = res.ops[0].attributes || {};
    expectSubset(attrs, {
      [FONT_COLOR_KEY]: "rgb(216, 57, 49)",
      [BACKGROUND_KEY]: "rgb(242, 243, 245)",
      [FONT_SIZE_KEY]: "20",
    });
  });

  it("deserializes inline style color and font-size", () => {
    const editor = createLeafEditor();
    const delta = htmlToDelta(
      editor,
      `<div><span style="color: rgb(46, 161, 33); font-size: 18px">x</span></div>`
    );
    expectSubset(delta.ops[0].attributes || {}, {
      [FONT_COLOR_KEY]: "rgb(46, 161, 33)",
      [FONT_SIZE_KEY]: "18",
    });
  });
});
