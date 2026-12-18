import { Delta } from "@block-kit/delta";

import { AlignPlugin } from "../../src/align";
import { ALIGN_KEY } from "../../src/align/types";
import { BoldPlugin } from "../../src/bold";
import { BOLD_KEY } from "../../src/bold/types";
import { BulletListPlugin } from "../../src/bullet-list";
import { LIST_TYPE_KEY } from "../../src/bullet-list/types";
import { DividerPlugin } from "../../src/divider";
import { DIVIDER_KEY } from "../../src/divider/types";
import { FontColorPlugin } from "../../src/font-color";
import { FONT_COLOR_KEY } from "../../src/font-color/types";
import { HeadingPlugin } from "../../src/heading";
import { HEADING_KEY } from "../../src/heading/types";
import { ImagePlugin } from "../../src/image";
import { IMAGE_KEY, IMAGE_SRC } from "../../src/image/types";
import { IndentPlugin } from "../../src/indent";
import { INDENT_LEVEL_KEY } from "../../src/indent/types";
import { ItalicPlugin } from "../../src/italic";
import { ITALIC_KEY } from "../../src/italic/types";
import { LineHeightPlugin } from "../../src/line-height";
import { LINE_HEIGHT_KEY } from "../../src/line-height/types";
import { LinkPlugin } from "../../src/link";
import { LINK_KEY } from "../../src/link/types";
import { OrderListPlugin } from "../../src/order-list";
import { QuotePlugin } from "../../src/quote";
import { QUOTE_KEY } from "../../src/quote/types";
import { UnderlinePlugin } from "../../src/underline";
import { UNDERLINE_KEY } from "../../src/underline/types";
import {
  createEditor,
  expectSubset,
  getLineAttributes,
  getLineText,
  htmlToDelta,
  roundTrip,
  serializeToHTML,
} from "./utils";

/** 构造全量插件编辑器 */
const createFullEditor = () =>
  createEditor(new Delta().insert("x").insertEOL(), [
    () => new BoldPlugin(),
    () => new ItalicPlugin(),
    () => new UnderlinePlugin(),
    () => new LinkPlugin(),
    () => new FontColorPlugin(),
    () => new HeadingPlugin(),
    () => new AlignPlugin(),
    () => new LineHeightPlugin(),
    () => new IndentPlugin(),
    () => new QuotePlugin(),
    () => new BulletListPlugin(),
    () => new OrderListPlugin(),
    () => new DividerPlugin(),
    () => new ImagePlugin(),
  ]);

describe("clipboard compose", () => {
  it("round trips multi-line mixed content", () => {
    const editor = createFullEditor();
    const delta = new Delta()
      // 标题行
      .insert("Title")
      .insertEOL({ [HEADING_KEY]: "h1", [ALIGN_KEY]: "center" })
      // 正文行: 粗体 + 斜体 + 下划线 + 链接 + 颜色
      .insert("bold", { [BOLD_KEY]: "true" })
      .insert("italic", { [ITALIC_KEY]: "true" })
      .insert("under", { [UNDERLINE_KEY]: "true" })
      .insert("link", { [LINK_KEY]: "https://a.com" })
      .insert("color", { [FONT_COLOR_KEY]: "rgb(216, 57, 49)" })
      .insertEOL()
      // 引用行
      .insert("quote")
      .insertEOL({ [QUOTE_KEY]: "true" })
      // 无序列表嵌套
      .insert("item1")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("item2")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet", [INDENT_LEVEL_KEY]: "1" })
      // 有序列表
      .insert("first")
      .insertEOL({ [LIST_TYPE_KEY]: "order", "list-start": "1" })
      // 分割线
      .insert(" ", { [DIVIDER_KEY]: "true" })
      .insertEOL()
      // 图片
      .insert(" ", { [IMAGE_KEY]: "true", [IMAGE_SRC]: "https://a.com/x.png" })
      .insertEOL();

    const res = roundTrip(editor, delta);
    // 文本逐行一致
    expect(getLineText(res, 0)).toBe("Title");
    expect(getLineText(res, 1)).toBe("bolditalicunderlinkcolor");
    expect(getLineText(res, 2)).toBe("quote");
    expect(getLineText(res, 3)).toBe("item1");
    expect(getLineText(res, 4)).toBe("item2");
    expect(getLineText(res, 5)).toBe("first");
    // 行级属性
    expectSubset(getLineAttributes(res, 0), { [HEADING_KEY]: "h1", [ALIGN_KEY]: "center" });
    expectSubset(getLineAttributes(res, 2), { [QUOTE_KEY]: "true" });
    expectSubset(getLineAttributes(res, 3), { [LIST_TYPE_KEY]: "bullet" });
    expectSubset(getLineAttributes(res, 4), {
      [LIST_TYPE_KEY]: "bullet",
      [INDENT_LEVEL_KEY]: "1",
    });
    // Void 节点
    expectSubset(res.ops.find(op => op.attributes?.[DIVIDER_KEY])!.attributes!, {
      [DIVIDER_KEY]: "true",
    });
    expectSubset(
      res.ops.find(op => op.attributes?.[IMAGE_KEY] && op.attributes?.[IMAGE_SRC])!.attributes!,
      {
        [IMAGE_KEY]: "true",
        [IMAGE_SRC]: "https://a.com/x.png",
      }
    );
  });

  it("preserves inline marks on heading line", () => {
    const editor = createFullEditor();
    const delta = new Delta()
      .insert("Head", { [BOLD_KEY]: "true", [FONT_COLOR_KEY]: "rgb(46, 161, 33)" })
      .insertEOL({ [HEADING_KEY]: "h2", [ALIGN_KEY]: "right", [LINE_HEIGHT_KEY]: "1.5" });
    const res = roundTrip(editor, delta);
    expect(getLineText(res, 0)).toBe("Head");
    expectSubset(getLineAttributes(res, 0), {
      [HEADING_KEY]: "h2",
      [ALIGN_KEY]: "right",
      [LINE_HEIGHT_KEY]: "1.5",
    });
    expectSubset(res.ops[0].attributes || {}, {
      [BOLD_KEY]: "true",
      [FONT_COLOR_KEY]: "rgb(46, 161, 33)",
    });
  });

  it("deserializes external complex HTML", () => {
    const editor = createFullEditor();
    const html = `
      <h1 style="text-align: center">Main</h1>
      <p><strong>bold</strong> and <a href="https://x.com">link</a></p>
      <blockquote><p>quote</p></blockquote>
      <ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>
      <ol start="3"><li>n3</li><li>n4</li></ol>
      <hr>
      <img src="https://x.com/i.png" width="100" height="50">
    `;
    const res = htmlToDelta(editor, html);
    // 标题
    expectSubset(getLineAttributes(res, 0), { [HEADING_KEY]: "h1", [ALIGN_KEY]: "center" });
    expect(getLineText(res, 0)).toBe("Main");
    // 粗体 + 链接同行
    const boldOp = res.ops.find(op => op.attributes?.[BOLD_KEY]);
    expect(boldOp && boldOp.insert).toBe("bold");
    const linkOp = res.ops.find(op => op.attributes?.[LINK_KEY]);
    expect(linkOp && linkOp.insert).toBe("link");
    // 列表
    expect(getLineAttributes(res, 3)[LIST_TYPE_KEY]).toBe("bullet");
    expect(getLineAttributes(res, 5)[INDENT_LEVEL_KEY]).toBe("1");
    // 有序列表起始序号
    const orderLine = res.ops.find(
      op => op.insert === "\n" && op.attributes?.[LIST_TYPE_KEY] === "order"
    )!;
    expect(orderLine.attributes!["list-start"]).toBe("3");
    // 分割线 & 图片
    expect(res.ops.some(op => op.attributes?.[DIVIDER_KEY])).toBe(true);
    expect(
      res.ops.some(
        op => op.attributes?.[IMAGE_KEY] && op.attributes?.["src"] === "https://x.com/i.png"
      )
    ).toBe(true);
  });

  it("deserializes external HTML with data noise stripped", () => {
    const editor = createFullEditor();
    // 来自飞书剪贴板, 已精简: 保留 DOM 层级与行内 style, 去除 data-*/class 与末尾 JSON 记录 span
    const html = `<div><h3>12312ABC</h3><blockquote><div>123<strong>123</strong>12</div></blockquote><div>312<span style="color:rgb(222,120,2);background-color:rgba(255,246,122,0.8)">3123</span>12<em>3</em>12</div></div>`;
    const res = htmlToDelta(editor, html);
    // 第 1 行: 三级标题
    expect(getLineText(res, 0)).toBe("12312ABC");
    expect(getLineAttributes(res, 0)[HEADING_KEY]).toBe("h3");
    // 第 2 行: 引用, 且保留粗体
    expect(getLineText(res, 1)).toBe("12312312");
    expect(getLineAttributes(res, 1)[QUOTE_KEY]).toBe("true");
    const boldOp = res.ops.find(op => op.attributes?.[BOLD_KEY]);
    expect(boldOp && boldOp.insert).toBe("123");
    // 第 3 行: 普通段落, 保留前景色与斜体
    expect(getLineText(res, 2)).toBe("312312312312");
    expect(getLineAttributes(res, 2)[HEADING_KEY]).toBeUndefined();
    const colorOp = res.ops.find(op => op.attributes?.[FONT_COLOR_KEY]);
    expect(colorOp && colorOp.insert).toBe("3123");
    const italicOp = res.ops.find(op => op.attributes?.[ITALIC_KEY]);
    expect(italicOp && italicOp.insert).toBe("3");
    // 三行结构
    expect(res.ops.filter(op => op.insert === "\n").length).toBe(3);
  });

  it("keeps block structure after round trip via serialize", () => {
    const editor = createFullEditor();
    const delta = new Delta()
      .insert("A")
      .insertEOL({ [HEADING_KEY]: "h1" })
      .insert("B")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" })
      .insert("C")
      .insertEOL({ [LIST_TYPE_KEY]: "bullet" });
    const html = serializeToHTML(editor, delta);
    // 结构正确: h1 + 单个 ul 含两个 li
    expect(html).toContain("<h1");
    expect((html.match(/<ul/g) || []).length).toBe(1);
    expect((html.match(/<li/g) || []).length).toBe(2);
  });
});
