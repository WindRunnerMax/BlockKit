import { BlockEditor } from "@block-kit/x-core";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BlockActionNavPlugin } from "../../src/navigator/modules/actions-menu";
import type { NavigatorContext } from "../../src/navigator/types";
import { BlockConvert } from "../../src/shared/modules/block-convert";
import { getPopupPosition } from "../../src/shared/utils/trigger";

/**
 * 构造测试编辑器: 注册 text / heading / quote 定义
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
  };
};

/**
 * 渲染菜单并收集所有元素 className
 */
const collectClasses = (node: ReactNode): string[] => {
  const html = renderToStaticMarkup(node as ReactElement);
  const doc = new DOMParser().parseFromString(html, "text/html");
  return [...doc.querySelectorAll("[class]")].map(el => el.getAttribute("class") || "");
};

describe("navigator action menu", () => {
  it("should render signal and banner sections", () => {
    const editor = createEditor();
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const classes = collectClasses(menu);
    expect(classes.some(c => c.startsWith("block-kit-x-nav-signal-menus"))).toBe(true);
    expect(classes.some(c => c.startsWith("block-kit-x-nav-banner-menus"))).toBe(true);
  });

  it("should hide unconvertible signal items instead of disabling", () => {
    const editor = createEditor();
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const classes = collectClasses(menu);
    // text 定义含 delta, quote 定义仅 type 不含 delta => 不可转换; heading 含 delta => 可转换且拆成 h1/h2/h3 三项
    const titles = Array.from(
      new DOMParser()
        .parseFromString(renderToStaticMarkup(menu as ReactElement), "text/html")
        .querySelectorAll(".block-kit-x-nav-signal-menu")
    ).map(e => e.getAttribute("title"));
    expect(titles).toEqual(["标题1", "标题2", "标题3"]);
    expect(classes.some(c => c.includes("disabled"))).toBe(false);
  });

  it("should render banner items without move up/down", () => {
    const editor = createEditor();
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const html = renderToStaticMarkup(menu as ReactElement);
    expect(html).toContain("复制");
    expect(html).toContain("剪切");
    expect(html).toContain("删除");
    expect(html).toContain("在下方添加");
    expect(html).not.toContain("上移");
    expect(html).not.toContain("下移");
  });

  it("should not render menu in readonly mode", () => {
    const editor = createEditor(true);
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    expect(menu).toBeNull();
  });

  it("should render 在下方添加 entry", () => {
    const editor = createEditor();
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const classes = collectClasses(menu);
    expect(classes.some(c => c.includes("block-kit-x-nav-menu-more"))).toBe(true);
  });

  it("should render add-below list in NavTrigger for empty line instead of action menu", () => {
    const editor = createEditor();
    const state = editor.state.getBlock("block1")!;
    state.data.delta = [];
    state.length = 0;
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    expect(menu).not.toBeNull();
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
