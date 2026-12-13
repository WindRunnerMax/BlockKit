import { Bind } from "@block-kit/utils";
import type { Block } from "@block-kit/x-json";

import type { BlockEditor } from "../editor";
import { EDITOR_EVENT } from "../event/bus";
import { copyBlocks } from "./modules/copy";
import { parseClipboardBlocks, pasteBlocks } from "./modules/paste";
import { deserializeHTML } from "./utils/deserialize";
import { serializeBlocks } from "./utils/serialize";

export class Clipboard {
  /**
   * 构造函数
   * @param editor
   */
  public constructor(protected editor: BlockEditor) {
    this.editor.event.on(EDITOR_EVENT.COPY, this.onCopy);
    this.editor.event.on(EDITOR_EVENT.CUT, this.onCut);
    this.editor.event.on(EDITOR_EVENT.PASTE, this.onPaste);
  }

  /**
   * 销毁模块
   */
  public destroy() {
    this.editor.event.off(EDITOR_EVENT.COPY, this.onCopy);
    this.editor.event.off(EDITOR_EVENT.CUT, this.onCut);
    this.editor.event.off(EDITOR_EVENT.PASTE, this.onPaste);
  }

  /**
   * 复制当前选区到剪贴板
   * @param event 剪贴板事件
   */
  public copy(event?: ClipboardEvent) {
    const sel = this.editor.selection.get();
    if (!sel) return void 0;
    const blocks = this.editor.lookup.getFragment(sel);
    if (!blocks || !blocks.length) return void 0;
    return copyBlocks(this.editor, blocks, event);
  }

  /**
   * 剪切当前选区到剪贴板
   * @param event 剪贴板事件
   */
  public cut(event?: ClipboardEvent) {
    const sel = this.editor.selection.get();
    if (!sel) return void 0;
    this.copy(event);
    if (this.editor.state.isReadonly()) return void 0;
    return this.editor.perform.deleteFragment(sel);
  }

  /**
   * 将剪贴板内容粘贴到当前选区
   * @param event 剪贴板事件
   */
  public paste(event: ClipboardEvent) {
    if (this.editor.state.isReadonly()) return void 0;
    const { blocks, source } = parseClipboardBlocks(this.editor, event);
    if (!blocks.length) return void 0;
    return pasteBlocks(this.editor, blocks, event, source);
  }

  /**
   * 将 Block 集合序列化为 DOM 片段
   * @param blocks Block 集合
   */
  public serialize(blocks: Block[]) {
    return serializeBlocks(this.editor, blocks);
  }

  /**
   * 将 HTML 反序列化为 Block 集合
   * @param html HTML 字符串
   */
  public deserialize(html: string) {
    return deserializeHTML(this.editor, html);
  }

  /**
   * OnCopy 事件
   * @param event
   */
  @Bind
  protected onCopy(event: ClipboardEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.copy(event);
  }

  /**
   * OnCut 事件
   * @param event
   */
  @Bind
  protected onCut(event: ClipboardEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.cut(event);
  }

  /**
   * OnPaste 事件
   * @param event
   */
  @Bind
  protected onPaste(event: ClipboardEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.paste(event);
  }
}
