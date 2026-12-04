import { Delta } from "@block-kit/delta";
import { isHTMLElement, TEXT_HTML } from "@block-kit/utils";

import { applyMarker, isMatchHTMLTag } from "../../src/clipboard/utils/deserialize";
import { getFragmentText, serializeHTML } from "../../src/clipboard/utils/serialize";
import { Editor } from "../../src/editor";
import type { CorePlugin } from "../../src/plugin/modules/implement";

describe("clipboard bold", () => {
  const editor = new Editor();
  const getMockedPlugin = (props: Pick<CorePlugin, "deserialize" | "serialize">): CorePlugin => {
    // @ts-expect-error private constructor
    return {
      editor,
      key: "",
      destroy: () => {},
      match: () => true,
      ...props,
    };
  };

  it("serialize", () => {
    const plugin = getMockedPlugin({
      serialize(context) {
        if (context.op.attributes?.bold) {
          const strong = document.createElement("strong");
          strong.appendChild(context.html);
          context.html = strong;
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    const delta = new Delta().insert("Hello", { bold: "true" }).insert("World").insertEOL();
    const root = editor.clipboard.copyModule.serialize(delta);
    const plainText = getFragmentText(root);
    const htmlText = serializeHTML(root);
    expect(plainText).toBe("HelloWorld");
    expect(htmlText).toBe(`<p><strong>Hello</strong>World</p>`);
  });

  it("serialize inline without EOL", () => {
    const plugin = getMockedPlugin({
      serialize(context) {
        if (context.op.attributes?.bold) {
          const strong = document.createElement("strong");
          strong.appendChild(context.html);
          context.html = strong;
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    // 无尾 EOL, 视为行内片段
    const delta = new Delta().insert("1", { bold: "true" }).insert("2");
    const root = editor.clipboard.copyModule.serialize(delta);
    const htmlText = serializeHTML(root);
    // 不包块级行容器, 直接内联输出
    expect(htmlText).toBe(`<strong>1</strong>2`);
  });

  it("serialize line with EOL", () => {
    const plugin = getMockedPlugin({
      serialize(context) {
        if (context.op.attributes?.bold) {
          const strong = document.createElement("strong");
          strong.appendChild(context.html);
          context.html = strong;
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    // 带尾 EOL, 视为完整行
    const delta = new Delta().insert("1", { bold: "true" }).insert("2").insertEOL();
    const root = editor.clipboard.copyModule.serialize(delta);
    const htmlText = serializeHTML(root);
    // 包标准段落 <p>
    expect(htmlText).toBe(`<p><strong>1</strong>2</p>`);
  });

  it("deserialize", () => {
    const plugin = getMockedPlugin({
      deserialize(context) {
        const { delta, html } = context;
        if (!isHTMLElement(html)) return context;
        if (
          isMatchHTMLTag(html, "strong") ||
          isMatchHTMLTag(html, "b") ||
          html.style.fontWeight === "bold"
        ) {
          applyMarker(delta, { bold: "true" });
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    const parser = new DOMParser();
    const transferHTMLText = `<div><strong>Hello</strong>World</div>`;
    const html = parser.parseFromString(transferHTMLText, TEXT_HTML);
    const rootDelta = editor.clipboard.pasteModule.deserialize(html.body);
    // 块级 div 会兜底补行尾 EOL
    expect(rootDelta.ops[0]).toEqual({ insert: "Hello", attributes: { bold: "true" } });
    expect(rootDelta.ops[1]).toEqual({ insert: "World" });
    expect(rootDelta.ops[2]).toEqual({ insert: "\n" });
  });
});
