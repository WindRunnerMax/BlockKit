import {
  BackgroundPlugin,
  BoldPlugin,
  FontColorPlugin,
  FontSizePlugin,
  InlineCodePlugin,
  ItalicPlugin,
  LinkPlugin,
  StrikePlugin,
  UnderlinePlugin,
} from "@block-kit/plugin";
import type { EditorPlugin } from "@block-kit/react";
import type { CreateTextEditorContext } from "@block-kit/x-core";
import { TextEditor } from "@block-kit/x-core";

/**
 * 获取基础的文本编辑器插件
 */
export const getBasicTextEditorPlugins = (): EditorPlugin[] => [
  new BoldPlugin(),
  new ItalicPlugin(),
  new UnderlinePlugin(),
  new StrikePlugin(),
  new InlineCodePlugin(),
  new FontSizePlugin(),
  new FontColorPlugin(),
  new BackgroundPlugin(),
  new LinkPlugin(),
];

/** 创建文本编辑器参数 */
export type CreateComplexTextEditorOptions = {
  /** 文本编辑器插件集合 */
  plugins?: EditorPlugin[];
};

/**
 * 创建文本编辑器
 * @param context
 * @param options
 */
export const createComplexTextEditor = (
  context: CreateTextEditorContext,
  options?: CreateComplexTextEditorOptions
): TextEditor => {
  const { plugins = getBasicTextEditorPlugins() } = options || {};
  const block = context.state.container.editor;
  const instance = new TextEditor({
    delta: context.delta,
    schema: block.schema.textSchema,
  });
  instance.plugin.register(plugins);
  return instance;
};
