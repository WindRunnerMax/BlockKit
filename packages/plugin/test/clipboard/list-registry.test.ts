import { Delta } from "@block-kit/delta";

import { BulletListPlugin } from "../../src/bullet-list";
import { LIST_TYPE_KEY } from "../../src/bullet-list/types";
import { OrderListPlugin } from "../../src/order-list";
import { LIST_START_KEY } from "../../src/order-list/types";
import { createEditor, serializeToHTML } from "./utils";

describe("clipboard list merge registration", () => {
  it("only bullet registered: bullet merged, order stays raw", () => {
    const editor = createEditor(new Delta().insert("x").insertEOL(), [
      e => new BulletListPlugin(e),
    ]);
    const delta = new Delta()
      .insert("b1")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("b2")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("o1")
      .insertEOL({ [LIST_TYPE_KEY]: "order", [LIST_START_KEY]: "1" });
    const html = serializeToHTML(editor, delta);
    // bullet 两行合并为单个 ul/li
    expect((html.match(/<ul/g) || []).length).toBe(1);
    expect((html.match(/<li/g) || []).length).toBe(2);
    // order 未注册, 不生成 ol
    expect((html.match(/<ol/g) || []).length).toBe(0);
  });

  it("only order registered: order merged, bullet stays raw", () => {
    const editor = createEditor(new Delta().insert("x").insertEOL(), [e => new OrderListPlugin(e)]);
    const delta = new Delta()
      .insert("o1")
      .insertEOL({ [LIST_TYPE_KEY]: "order", [LIST_START_KEY]: "1" })
      .insert("o2")
      .insertEOL({ [LIST_TYPE_KEY]: "order", [LIST_START_KEY]: "2" })
      .insert("b1")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" });
    const html = serializeToHTML(editor, delta);
    // order 两行合并为单个 ol/li
    expect((html.match(/<ol/g) || []).length).toBe(1);
    expect((html.match(/<li/g) || []).length).toBe(2);
    // bullet 未注册, 不生成 ul
    expect((html.match(/<ul/g) || []).length).toBe(0);
  });

  it("both registered: each merged separately", () => {
    const editor = createEditor(new Delta().insert("x").insertEOL(), [
      e => new BulletListPlugin(e),
      e => new OrderListPlugin(e),
    ]);
    const delta = new Delta()
      .insert("b1")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("b2")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("o1")
      .insertEOL({ [LIST_TYPE_KEY]: "order", [LIST_START_KEY]: "1" });
    const html = serializeToHTML(editor, delta);
    expect((html.match(/<ul/g) || []).length).toBe(1);
    expect((html.match(/<ol/g) || []).length).toBe(1);
  });
});
