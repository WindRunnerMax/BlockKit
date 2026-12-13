import { BlockEditor } from "@block-kit/x-core";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BlockActionNavPlugin } from "../../src/navigator/modules/actions-menu";
import type { NavigatorContext } from "../../src/navigator/types";
import { getPopupPosition } from "../../src/shared/utils/trigger";

/**
 * 构造测试编辑器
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
 * - 函数是组件无法直接读取内部 DOM, 因此用静态渲染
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

  it("should render 7 signal icon buttons", () => {
    const editor = createEditor();
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const classes = collectClasses(menu);
    expect(classes.filter(c => c.split(" ")[0] === "block-kit-x-nav-signal-menu").length).toBe(7);
  });

  it("should render banner items", () => {
    const editor = createEditor();
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const classes = collectClasses(menu);
    expect(
      classes.filter(c => c.split(" ")[0] === "block-kit-x-nav-menu").length
    ).toBeGreaterThanOrEqual(6);
  });

  it("should disable all signal buttons in readonly mode", () => {
    const editor = createEditor(true);
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const classes = collectClasses(menu);
    const disabled = classes.filter(c => c.includes("block-kit-x-nav-signal-menu-disabled"));
    expect(disabled.length).toBe(7);
  });

  it("should render 在下方添加 entry", () => {
    const editor = createEditor();
    const menu = BlockActionNavPlugin.renderNavigator().menu!(createContext(editor));
    const classes = collectClasses(menu);
    expect(classes.some(c => c.includes("block-kit-x-nav-menu-more"))).toBe(true);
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
