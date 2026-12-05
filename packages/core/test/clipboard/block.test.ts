import { Delta } from "@block-kit/delta";
import { isHTMLElement, ROOT_BLOCK, TEXT_HTML } from "@block-kit/utils";

import { isMatchHTMLTag } from "../../src/clipboard/utils/deserialize";
import { getFragmentText, serializeHTML } from "../../src/clipboard/utils/serialize";
import { Editor } from "../../src/editor";
import type { CorePlugin } from "../../src/plugin/modules/implement";

describe("clipboard block", () => {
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
    const block = new Delta().insert("inside").insertEOL();
    const inside = editor.clipboard.copyModule.serialize(block);
    const plugin = getMockedPlugin({
      serialize(context) {
        const { op } = context;
        if (op.attributes?._ref) {
          const element = document.createElement("div");
          element.setAttribute("data-block", op.attributes._ref);
          element.appendChild(inside);
          context.html = element;
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    const delta = new Delta().insert(" ", { _ref: "id" });
    const root = editor.clipboard.copyModule.serialize(delta);
    const plainText = getFragmentText(root);
    const htmlText = serializeHTML(root);
    expect(plainText.replace(/\n/g, "")).toBe("inside");
    expect((plainText.match(/inside/g) || []).length).toBe(1);
    // 外层 block 插件已产出块级元素, 兜底分支直接使用不二次包裹
    expect(htmlText).toBe(`<div data-block="id"><p>inside</p></div>`);
  });

  it("deserialize", () => {
    const deltas: Record<string, Delta> = {};
    const plugin = getMockedPlugin({
      deserialize(context) {
        const { html } = context;
        if (!isHTMLElement(html)) return context;
        if (isMatchHTMLTag(html, "div") && html.hasAttribute("data-block")) {
          const id = html.getAttribute("data-block")!;
          deltas[id] = context.delta;
          context.delta = new Delta().insert(" ", { _ref: id });
        }
        return context;
      },
    });
    editor.plugin.register([plugin]);
    const parser = new DOMParser();
    const transferHTMLText = `<div data-node="true"><div data-block="id"><div data-node="true">inside</div></div></div>`;
    const html = parser.parseFromString(transferHTMLText, TEXT_HTML);
    const rootDelta = editor.clipboard.pasteModule.deserialize(html.body);
    deltas[ROOT_BLOCK] = rootDelta;
    expect(deltas[ROOT_BLOCK].ops).toEqual([
      { insert: " ", attributes: { _ref: "id" } },
      { insert: "\n" },
    ]);
    // 内层 div 为块级节点, 子树无行尾时补 EOL
    expect(deltas["id"].ops).toEqual([{ insert: "inside" }, { insert: "\n" }]);
  });
});
