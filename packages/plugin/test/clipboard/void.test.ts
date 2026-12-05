import { Delta } from "@block-kit/delta";

import { DividerPlugin } from "../../src/divider";
import { DIVIDER_KEY } from "../../src/divider/types";
import { EmojiPlugin } from "../../src/emoji";
import { EMOJI_KEY } from "../../src/emoji/types";
import { ImagePlugin } from "../../src/image";
import {
  IMAGE_HEIGHT,
  IMAGE_KEY,
  IMAGE_SCALE,
  IMAGE_SRC,
  IMAGE_WIDTH,
} from "../../src/image/types";
import { MentionPlugin } from "../../src/mention";
import { MENTION_KEY, MENTION_NAME } from "../../src/mention/types";
import { createEditor, expectSubset, htmlToDelta, roundTrip, serializeToHTML } from "./utils";

/** 构造带 Void/Embed 插件的编辑器 */
const createVoidEditor = () =>
  createEditor(new Delta().insert("x").insertEOL(), [
    e => new DividerPlugin(e),
    e => new ImagePlugin(e),
    e => new MentionPlugin(e),
    e => new EmojiPlugin(e),
  ]);

describe("clipboard void/embed", () => {
  it("round trips divider", () => {
    const editor = createVoidEditor();
    const delta = new Delta().insert(" ", { [DIVIDER_KEY]: "true" }).insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toContain("<hr");
    const res = roundTrip(editor, delta);
    expectSubset(res.ops[0].attributes || {}, { [DIVIDER_KEY]: "true" });
  });

  it("round trips image with src / size / scale", () => {
    const editor = createVoidEditor();
    const delta = new Delta()
      .insert(" ", {
        [IMAGE_KEY]: "true",
        [IMAGE_SRC]: "https://a.com/x.png",
        [IMAGE_WIDTH]: "200",
        [IMAGE_HEIGHT]: "100",
        [IMAGE_SCALE]: "0.5",
      })
      .insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toContain('src="https://a.com/x.png"');
    expect(html).toContain('width="200"');
    expect(html).toContain('data-scale="0.5"');
    const res = roundTrip(editor, delta);
    expectSubset(res.ops[0].attributes || {}, {
      [IMAGE_KEY]: "true",
      [IMAGE_SRC]: "https://a.com/x.png",
      [IMAGE_WIDTH]: "200",
      [IMAGE_HEIGHT]: "100",
      [IMAGE_SCALE]: "0.5",
    });
  });

  it("deserializes external img", () => {
    const editor = createVoidEditor();
    const res = htmlToDelta(editor, `<img src="https://b.com/y.png" width="320" height="180">`);
    expectSubset(res.ops[0].attributes || {}, {
      [IMAGE_KEY]: "true",
      [IMAGE_SRC]: "https://b.com/y.png",
      [IMAGE_WIDTH]: "320",
      [IMAGE_HEIGHT]: "180",
    });
  });

  it("round trips mention", () => {
    const editor = createVoidEditor();
    const delta = new Delta()
      .insert(" ", { [MENTION_KEY]: "true", [MENTION_NAME]: "alice" })
      .insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toContain('data-mention="alice"');
    const res = roundTrip(editor, delta);
    expectSubset(res.ops[0].attributes || {}, {
      [MENTION_KEY]: "true",
      [MENTION_NAME]: "alice",
    });
  });

  it("round trips emoji custom tag", () => {
    const editor = createVoidEditor();
    const delta = new Delta().insert(" ", { [EMOJI_KEY]: "smile" }).insertEOL();
    const html = serializeToHTML(editor, delta);
    expect(html).toContain('id="smile"');
    expect(html).toContain("em-emoji");
    const res = roundTrip(editor, delta);
    expectSubset(res.ops[0].attributes || {}, { [EMOJI_KEY]: "smile" });
  });
});
