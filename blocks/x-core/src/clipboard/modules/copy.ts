import { TSON } from "@block-kit/utils";
import type { Block } from "@block-kit/x-json";

import type { BlockEditor } from "../../editor";
import { CALLER_TYPE } from "../../plugin/types";
import type { CopyContext } from "../types";
import { TEXT_BLOCK } from "../types";
import { getFragmentText, serializeHTML } from "../utils/dom";
import { serializeBlocks } from "../utils/serialize";

/**
 * 复制 Block 集合到剪贴板
 * @param editor 编辑器实例
 * @param blocks Block 集合
 * @param event 剪贴板事件, 缺省时使用 execCommand 兜底
 */
export const copyBlocks = (editor: BlockEditor, blocks: Block[], event?: ClipboardEvent) => {
  const html = serializeBlocks(editor, blocks);
  const context: CopyContext = { blocks, html, extra: {} };
  editor.plugin.call(CALLER_TYPE.WILL_SET_CLIPBOARD, context);
  const data: Record<string, string> = {
    "text/plain": getFragmentText(context.html),
    "text/html": serializeHTML(context.html),
    [TEXT_BLOCK]: TSON.stringify(blocks) || "",
    ...context.extra,
  };
  if (event && event.clipboardData) {
    for (const [key, value] of Object.entries(data)) {
      event.clipboardData.setData(key, value);
    }
    event.preventDefault();
    event.stopPropagation();
    return void 0;
  }
  return writeClipboard(data);
};

/**
 * 写入系统剪贴板
 * - 优先使用 Clipboard API, 不支持时降级为 execCommand
 * @param data 剪贴板数据
 */
const writeClipboard = (data: Record<string, string>) => {
  if (navigator.clipboard && navigator.clipboard.write) {
    const items: Record<string, Blob> = {};
    for (const [key, value] of Object.entries(data)) {
      items[key] = new Blob([value], { type: key });
    }
    const plain = data["text/plain"] || "";
    const html = data["text/html"] || "";
    const clipboardItem = new ClipboardItem({
      "text/plain": new Blob([plain], { type: "text/plain" }),
      "text/html": new Blob([html], { type: "text/html" }),
    });
    navigator.clipboard.write([clipboardItem]).catch(() => {
      execCopyCommand(plain);
    });
    return void 0;
  }
  execCopyCommand(data["text/plain"] || "");
};

/**
 * 使用 execCommand 写入纯文本
 * @param text 纯文本
 */
const execCopyCommand = (text: string) => {
  const textarea = document.createElement("textarea");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
};
