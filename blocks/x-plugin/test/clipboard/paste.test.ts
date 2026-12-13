import { BlockEditor } from "@block-kit/x-core";

import { HeadingXPlugin } from "../../src/heading";
import { QuoteXPlugin } from "../../src/quote";
import { TextXPlugin } from "../../src/text";

/**
 * 构造测试用编辑器数据
 */
const getBlocks = () => ({
  root: {
    id: "root",
    version: 1,
    data: { type: "ROOT", children: ["block1", "block2"], parent: "" },
  },
  block1: {
    id: "block1",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "Hello" }], parent: "root" },
  },
  block2: {
    id: "block2",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "World" }], parent: "root" },
  },
});

/**
 * 创建带文本/标题插件的编辑器
 */
const createEditor = () => {
  const editor = new BlockEditor({ initial: getBlocks() as never });
  editor.plugin.register([
    new TextXPlugin(editor),
    new HeadingXPlugin(editor),
    new QuoteXPlugin(editor),
  ]);
  return editor;
};

/**
 * 创建模拟剪贴板事件
 * @param data 剪贴板数据
 */
const createClipboardEvent = (data: Record<string, string>): ClipboardEvent => {
  const store: Record<string, string> = { ...data };
  const clipboardData = {
    types: Object.keys(store),
    getData: (key: string) => store[key] || "",
    setData: (key: string, value: string) => {
      store[key] = value;
    },
  };
  return { clipboardData } as unknown as ClipboardEvent;
};

/**
 * 设置块尾光标
 * @param editor 编辑器实例
 * @param id 块 id
 * @param offset 偏移
 */
const setCaret = (editor: BlockEditor, id: string, offset: number) => {
  // 使用 selection.set 直接设置模型选区
  const state = editor.state.getBlock(id)!;
  const entry = { id, type: "T" as const, start: Math.min(offset, state.length), len: 0 };
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { Range } = require("@block-kit/x-core");
  editor.selection.set(new Range([entry]));
};

describe("clipboard structured paste", () => {
  it("should insert heading html as new block", () => {
    const editor = createEditor();
    setCaret(editor, "block1", 5);
    const event = createClipboardEvent({ "text/html": "<h2>标题</h2>" });
    editor.clipboard.paste(event);
    const root = editor.state.getRootBlock();
    // 原块内容不变, 新增 heading 块
    const text = editor.state
      .getBlock("block1")!
      .data.delta!.map(op => op.insert)
      .join("");
    expect(text).toBe("Hello");
    const types = root.children.map(child => child.data.type);
    expect(types).toContain("heading");
    const heading = root.children.find(child => child.data.type === "heading")!;
    expect(heading.data.level).toBe("h2");
  });

  it("should insert quote html as container block", () => {
    const editor = createEditor();
    setCaret(editor, "block1", 5);
    const event = createClipboardEvent({ "text/html": "<blockquote><p>引用</p></blockquote>" });
    editor.clipboard.paste(event);
    const types = editor.state.getRootBlock().children.map(child => child.data.type);
    expect(types).toContain("quote");
  });

  it("should keep plain text inline", () => {
    const editor = createEditor();
    setCaret(editor, "block1", 5);
    const event = createClipboardEvent({ "text/plain": "XYZ" });
    editor.clipboard.paste(event);
    const text = editor.state
      .getBlock("block1")!
      .data.delta!.map(op => op.insert)
      .join("");
    expect(text).toBe("HelloXYZ");
    expect(editor.state.getRootBlock().children.length).toBe(2);
  });
});
