import type { Editor } from "@block-kit/core";
import { CALLER_TYPE, CorePlugin, Editor as EditorClass, serializeHTML } from "@block-kit/core";
import type { Delta } from "@block-kit/delta";
import { Delta as DeltaClass } from "@block-kit/delta";
import { TEXT_HTML } from "@block-kit/utils";

/**
 * 构造编辑器实例并注册插件
 * @param delta 初始内容
 * @param plugins 待注册的插件工厂
 */
export const createEditor = (
  delta: Delta,
  plugins: Array<(editor: Editor) => CorePlugin> = []
) => {
  const editor = new EditorClass({ delta });
  // 插件构造时从静态属性注入编辑器实例
  CorePlugin.editor = editor;
  const instances = plugins.map(factory => factory(editor));
  editor.plugin.register(instances);
  return editor;
};

/**
 * 复制序列化: Delta => HTML 字符串
 * @param editor
 * @param delta
 */
export const serializeToHTML = (editor: Editor, delta: Delta): string => {
  const root = editor.clipboard.copyModule.serialize(delta);
  // 触发 WILL_SET_CLIPBOARD 以完成列表合并等二次处理
  editor.plugin.call(CALLER_TYPE.WILL_SET_CLIPBOARD, { delta, html: root });
  return serializeHTML(root);
};

/**
 * 反序列化: HTML 字符串 => Delta
 * @param editor
 * @param html
 */
export const htmlToDelta = (editor: Editor, html: string): Delta => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, TEXT_HTML);
  return editor.clipboard.pasteModule.deserialize(doc.body);
};

/**
 * 复制-粘贴往返
 * @param editor
 * @param delta
 */
export const roundTrip = (editor: Editor, delta: Delta): Delta => {
  const html = serializeToHTML(editor, delta);
  return htmlToDelta(editor, html);
};

/**
 * 检索某行的行级属性
 * @param delta
 * @param line
 */
export const getLineAttributes = (delta: Delta, line: number): Record<string, string> => {
  let current = 0;
  for (const op of delta.ops) {
    if (op.insert === "\n") {
      if (current === line) return (op.attributes || {}) as Record<string, string>;
      current++;
    }
  }
  return {};
};

/**
 * 检索某行拼接后的文本
 * @param delta
 * @param line
 */
export const getLineText = (delta: Delta, line: number): string => {
  let current = 0;
  let text = "";
  for (const op of delta.ops) {
    if (op.insert === "\n") {
      if (current === line) return text;
      current++;
      continue;
    }
    if (current === line && typeof op.insert === "string") {
      text += op.insert;
    }
  }
  return text;
};

/**
 * 子集断言: 实际值需包含期望键值
 * @param actual
 * @param expected
 */
export const expectSubset = (
  actual: Record<string, unknown>,
  expected: Record<string, unknown>
) => {
  Object.keys(expected).forEach(key => {
    expect(actual[key]).toBe(expected[key]);
  });
};

/**
 * 空 Delta 构造
 */
export const emptyDelta = () => new DeltaClass();
