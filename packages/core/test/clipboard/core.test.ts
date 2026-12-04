import { Delta, isEOLOp, MutateDelta } from "@block-kit/delta";
import { isHTMLElement, TEXT_HTML } from "@block-kit/utils";

import { getFragmentText, serializeHTML } from "../../src/clipboard/utils/serialize";
import { Editor } from "../../src/editor";
import type { CorePlugin } from "../../src/plugin/modules/implement";

describe("clipboard core", () => {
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

  it("serialize keeps last line without trailing EOL", () => {
    // 兜底分支: delta 末尾无 EOL 时补空 EOL, 结构正确且不重复 append
    const plugin = getMockedPlugin({
      serialize(context) {
        if (isEOLOp(context.op) && context.op.attributes?.heading) {
          const element = document.createElement(context.op.attributes.heading);
          element.appendChild(context.html);
          context.html = element;
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    const delta = new MutateDelta().insert("A").insert("\n", { heading: "h1" }).insert("Tail");
    const root = editor.clipboard.copyModule.serialize(delta);
    const htmlText = serializeHTML(root);
    // 末行无 EOL 视为行内片段, 直接输出内联内容, 不包块级容器
    expect(htmlText).toBe(`<h1>A</h1>Tail`);
  });

  it("inline fragment round trip keeps no EOL", () => {
    // 行内选区(无尾 EOL) 序列化为内联, 反序列化不应补回车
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
    const delta = new MutateDelta().insert("1", { bold: "true" }).insert("2");
    const root = editor.clipboard.copyModule.serialize(delta);
    const htmlText = serializeHTML(root);
    // 只有一个内联节点, 不包 <p>
    expect(htmlText).toBe(`<strong>1</strong>2`);
    const parser = new DOMParser();
    const parsed = parser.parseFromString(htmlText, TEXT_HTML);
    const res = editor.clipboard.pasteModule.deserialize(parsed.body);
    // 反序列化无回车
    expect(res.ops.some(op => op.insert === "\n")).toBe(false);
  });

  it("deserialize passes parent node to context", () => {
    const parents: Array<Node | null> = [];
    const plugin = getMockedPlugin({
      deserialize(context) {
        if (isHTMLElement(context.html) && context.html.tagName.toLowerCase() === "li") {
          parents.push(context.parent);
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    const parser = new DOMParser();
    const html = parser.parseFromString(`<ul><li>one</li><li>two</li></ul>`, TEXT_HTML);
    editor.clipboard.pasteModule.deserialize(html.body);
    // li 的 parent 应为对应的 ul 容器
    expect(parents.length).toBe(2);
    parents.forEach(parent => {
      expect(parent).not.toBeNull();
      expect((parent as HTMLElement).tagName.toLowerCase()).toBe("ul");
    });
  });

  it("deserialize appends EOL for plain block node", () => {
    // 块级节点未产生行尾时统一兜底补一个 EOL
    const plugin = getMockedPlugin({ deserialize: context => context });
    editor.plugin.register([plugin]);
    const parser = new DOMParser();
    const html = parser.parseFromString(`<div>Hello</div>`, TEXT_HTML);
    const delta = editor.clipboard.pasteModule.deserialize(html.body);
    // 块级节点兜底补 EOL, 文本与换行分开存储
    expect(delta.ops).toEqual([{ insert: "Hello" }, { insert: "\n" }]);
  });

  it("getFragmentText appends newline for node elements", () => {
    const parser = new DOMParser();
    const html = parser.parseFromString(
      `<div data-node="true">a</div><div data-node="true">b</div>`,
      TEXT_HTML
    );
    expect(getFragmentText(html.body)).toBe("a\nb");
  });
});
