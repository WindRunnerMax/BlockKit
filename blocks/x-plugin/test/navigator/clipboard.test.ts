import { BlockEditor } from "@block-kit/x-core";

import { DEFAULT_NAV_PLUGINS } from "../../src/navigator/modules";
import { BlockActionNavPlugin } from "../../src/navigator/modules/actions-menu";
import { ClipboardNavPlugin } from "../../src/navigator/modules/clipboard";
import type { NavigatorContext } from "../../src/navigator/types";

/**
 * 构造测试用编辑器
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
 * @param editor 编辑器实例
 * @param closePopup 关闭弹层回调
 */
const createContext = (editor: BlockEditor, closePopup = () => void 0) => {
  const state = editor.state.getBlock("block1")!;
  const context: NavigatorContext = {
    block: { state, classList: [], style: {}, children: null },
    state,
    editor,
    closePopup,
    restoreSelection: () => void 0,
    convert: () => null,
    ancestors: [],
  };
  return context;
};

describe("navigator clipboard plugin", () => {
  it("should include action plugin in default plugins", () => {
    expect(DEFAULT_NAV_PLUGINS).toContain(BlockActionNavPlugin);
  });

  it("should expose menu renderer", () => {
    const result = ClipboardNavPlugin.renderNavigator();
    expect(typeof result.menu).toBe("function");
  });

  it("should call clipboard copy and close popup", () => {
    const editor = createEditor();
    let copied = 0;
    let closed = 0;
    editor.clipboard.copy = () => {
      copied++;
    };
    const context = createContext(editor, () => {
      closed++;
    });
    const menu = ClipboardNavPlugin.renderNavigator().menu!(context) as React.ReactElement;
    expect(menu).toBeTruthy();
    (menu.props as { onClick: () => void }).onClick();
    expect(copied).toBe(1);
    expect(closed).toBe(1);
  });

  it("should not render menu in readonly mode", () => {
    const editor = createEditor(true);
    let copied = 0;
    editor.clipboard.copy = () => {
      copied++;
    };
    const context = createContext(editor);
    const menu = ClipboardNavPlugin.renderNavigator().menu!(context);
    expect(menu).toBeNull();
    expect(copied).toBe(0);
  });
});

describe("navigator action menu plugin", () => {
  it("should expose menu renderer", () => {
    const result = BlockActionNavPlugin.renderNavigator();
    expect(typeof result.menu).toBe("function");
  });

  it("should render menu element for non-empty blocks", () => {
    const editor = createEditor();
    const result = BlockActionNavPlugin.renderNavigator();
    // 非空块 (文本类 / 结构块) 均提供 menu 剪贴板操作行
    expect(result.menu!(createContext(editor))).toBeTruthy();
    // 未定义转换时不渲染转换图标
    const state = editor.state.getBlock("block1")!;
    const codeCtx = { ...createContext(editor), state: { ...state, type: "code" } as never };
    expect(result.menu!(codeCtx)).not.toBeNull();
  });
});
