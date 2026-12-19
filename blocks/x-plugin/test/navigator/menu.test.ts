import { BlockEditor } from "@block-kit/x-core";
import type { ReactElement, ReactNode } from "react";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BlockActionNavPlugin } from "../../src/navigator/modules/actions-menu";
import type { NavigatorContext, NavigatorConvertItem } from "../../src/navigator/types";
import { BlockConvert } from "../../src/shared/modules/block-convert";
import { getPopupPosition } from "../../src/shared/utils/trigger";

/**
 * 构造测试编辑器: 注册全部块类型定义
 */
const createEditor = (readonly = false) => {
  const editor = new BlockEditor({
    initial: {
      root: {
        id: "root",
        version: 1,
        data: { type: "ROOT", children: ["block1", "block2"], parent: "" },
      },
      block1: {
        id: "block1",
        version: 1,
        data: { type: "text", children: [], delta: [{ insert: "A" }], parent: "root" },
      },
      block2: {
        id: "block2",
        version: 1,
        data: { type: "text", children: [], delta: [{ insert: "B" }], parent: "root" },
      },
    } as never,
  });
  BlockConvert.register(editor, "text", { type: "text", delta: [] });
  BlockConvert.register(editor, "heading", { type: "heading", level: "h1", delta: [] });
  BlockConvert.register(editor, "quote", { type: "quote" });
  BlockConvert.register(editor, "bullet", { type: "bullet", delta: [] });
  BlockConvert.register(editor, "ordered", { type: "ordered", start: -1, delta: [] });
  BlockConvert.register(editor, "code", { type: "code", language: null, delta: [] });
  BlockConvert.register(editor, "table", { type: "table", size: [2, 2], config: [] });
  readonly && editor.state.set("READONLY", true);
  return editor;
};

/**
 * 构造 Navigator 上下文
 */
const createContext = (editor: BlockEditor): NavigatorContext => {
  const state = editor.state.getBlock("block1")!;
  return {
    block: { state, classList: [], style: {}, children: null },
    state,
    editor,
    closePopup: () => void 0,
    restoreSelection: () => void 0,
    convert: () => null,
    ancestors: [],
  };
};

/** 从节点收集 signal 图标 title */
const collectSignalTitles = (node: ReactNode): string[] => {
  const html = renderToStaticMarkup(createElement(Fragment, null, node));
  return [
    ...new DOMParser()
      .parseFromString(html, "text/html")
      .querySelectorAll(".block-kit-x-nav-signal-menu"),
  ].map(e => e.getAttribute("title") || "");
};

/** 从节点收集 menu 列表项文案 */
const collectMenuNames = (node: ReactNode): string[] => {
  const html = renderToStaticMarkup(node as ReactElement);
  return [
    ...new DOMParser()
      .parseFromString(html, "text/html")
      .querySelectorAll(".block-kit-x-nav-banner-menus .block-kit-x-nav-menu-name"),
  ].map(e => e.textContent || "");
};

describe("navigator action menu", () => {
  /** 用文本块的转换项构造 context (模拟 schedule 的 convert) */
  const withConvert = (
    editor: BlockEditor,
    items: NavigatorConvertItem[] | null,
    type = "text"
  ): NavigatorContext => {
    const state = editor.state.getBlock("block1")!;
    return {
      ...createContext(editor),
      state: { ...state, type } as never,
      convert: () => items,
    };
  };
  const headingItems: NavigatorConvertItem[] = [
    { key: "h1", to: "heading", icon: null, text: "标题1", merge: { level: "h1" } },
    { key: "h2", to: "heading", icon: null, text: "标题2", merge: { level: "h2" } },
  ];

  it("should render text block: convert icons + clipboard rows", () => {
    const editor = createEditor();
    const result = BlockActionNavPlugin.renderNavigator();
    const ctx = withConvert(editor, headingItems);
    const simple = result.simple!(ctx)!;
    expect(collectSignalTitles(simple.el)).toEqual(["标题1", "标题2"]);
    expect(collectMenuNames(result.menu!(ctx))).toEqual(["复制", "剪切", "删除", "在下方添加"]);
  });

  it("should not render convert icons when no convert is defined", () => {
    const editor = createEditor();
    const result = BlockActionNavPlugin.renderNavigator();
    expect(result.simple!(withConvert(editor, null))).toBeNull();
    // 删除项不再使用 danger 样式 (与复制/剪切一致)
    const html = renderToStaticMarkup(
      result.menu!(withConvert(editor, headingItems)) as ReactElement
    );
    expect(html).not.toContain("block-kit-x-nav-menu-danger");
  });

  it("should render structural block with menu only (no convert icons)", () => {
    const editor = createEditor();
    const result = BlockActionNavPlugin.renderNavigator();
    for (const type of ["table", "code"]) {
      const ctx = withConvert(editor, headingItems, type);
      expect(result.simple!(ctx)).toBeNull();
      const html = renderToStaticMarkup(result.menu!(ctx) as ReactElement);
      expect(html).toContain("复制");
      expect(html).toContain("在下方添加");
      expect(html).not.toContain("上移");
    }
  });

  it("should not render in readonly mode", () => {
    const editor = createEditor(true);
    const result = BlockActionNavPlugin.renderNavigator();
    expect(result.menu!(withConvert(editor, headingItems))).toBeNull();
    expect(result.simple!(withConvert(editor, headingItems))).toBeNull();
  });

  it("should render empty line panel: convert icons + structural insert list", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    state.data.delta = [];
    state.length = 0;
    const result = BlockActionNavPlugin.renderNavigator();
    const ctx = withConvert(editor, headingItems);
    expect(collectSignalTitles(result.simple!(ctx)!.el)).toEqual(["标题1", "标题2"]);
    expect(collectMenuNames(result.menu!(ctx))).toEqual(["代码块", "表格"]);
  });
});

describe("trigger popup position", () => {
  const rect = {
    current: {
      left: 100,
      right: 200,
      top: 50,
      bottom: 80,
      width: 100,
      height: 30,
    } as DOMRect,
  };

  it("should position right popup at element right edge", () => {
    const style = getPopupPosition(rect, "right", document.body, { top: 0, left: 10 });
    expect(style.left).toBe(210);
    expect(style.transform).toBe("translate(0, -50%)");
  });

  it("should keep left popup at element left edge", () => {
    const style = getPopupPosition(rect, "left", document.body);
    expect(style.left).toBe(100);
    expect(style.transform).toBe("translate(-100%, -50%)");
  });

  it("should keep lt popup at element left edge", () => {
    const style = getPopupPosition(rect, "lt", document.body);
    expect(style.left).toBe(100);
    expect(style.transform).toBe("translate(-100%, 0)");
  });

  it("should apply scroll offset when container is body", () => {
    const prev = document.documentElement.scrollTop;
    Object.defineProperty(document.documentElement, "scrollTop", { value: 20, configurable: true });
    const style = getPopupPosition(rect, "right", document.body);
    expect(style.top).toBe(50 + 15 + 20);
    Object.defineProperty(document.documentElement, "scrollTop", {
      value: prev,
      configurable: true,
    });
  });
});
