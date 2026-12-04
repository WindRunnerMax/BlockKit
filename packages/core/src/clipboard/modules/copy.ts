import type { Delta } from "@block-kit/delta";
import type { Op } from "@block-kit/delta";
import { EOL, isEOLOp, normalizeEOL } from "@block-kit/delta";
import type { ClipboardTransfer } from "@block-kit/utils";
import { Clipboard, TEXT_HTML, TEXT_PLAIN } from "@block-kit/utils";

import type { Editor } from "../../editor";
import { CALLER_TYPE } from "../../plugin/types";
import type { CopyContext, SerializeContext } from "../types";
import { TEXT_DOC } from "../types";
import { isMatchBlockTag } from "../utils/deserialize";
import { getFragmentText, serializeHTML } from "../utils/serialize";

export class Copy {
  /**
   * 构造函数
   * @param editor
   */
  public constructor(protected editor: Editor) {}

  /**
   * 复制 Delta 到剪贴板
   * @param delta
   */
  public copy(delta: Delta, event?: ClipboardEvent) {
    const rootNode = this.serialize(delta);
    const context: CopyContext = { delta: delta, html: rootNode };
    this.editor.plugin.call(CALLER_TYPE.WILL_SET_CLIPBOARD, context);
    const plainText = getFragmentText(context.html);
    const htmlText = serializeHTML(context.html);
    const editorText = JSON.stringify(delta.ops);
    const dataTransfer: ClipboardTransfer = {
      [TEXT_PLAIN]: plainText,
      [TEXT_HTML]: htmlText,
      [TEXT_DOC]: editorText,
      ...context.extra,
    };
    this.editor.logger.info("Set Clipboard Data:", dataTransfer);
    if (event) {
      Clipboard.writeDataTransfer(dataTransfer, event);
    } else {
      Clipboard.execCopyCommand(dataTransfer);
      this.editor.selection.focus();
    }
  }

  /**
   * 序列化 Delta 为 HTML
   * @param delta
   * @param rootNode
   */
  public serialize(delta: Delta): DocumentFragment;
  public serialize<T extends Node>(delta: Delta, rootNode?: T): T;
  public serialize<T extends Node>(delta: Delta, rootNode?: T): T {
    const root = rootNode || document.createDocumentFragment();
    let lineFragment = document.createDocumentFragment();
    const ops = normalizeEOL(delta.ops);
    for (const op of ops) {
      if (isEOLOp(op)) {
        const context: SerializeContext = { op, html: lineFragment };
        this.editor.plugin.call(CALLER_TYPE.SERIALIZE, context);
        // 未被子插件接管为块级元素时, 用 <p> 作为普通段落行容器
        const lineNode = this.normalizeLineNode(context.html);
        root.appendChild(lineNode);
        lineFragment = document.createDocumentFragment();
        continue;
      }
      const text = op.insert || "";
      const textNode = document.createTextNode(text);
      const context: SerializeContext = { op, html: textNode };
      this.editor.plugin.call(CALLER_TYPE.SERIALIZE, context);
      lineFragment.appendChild(context.html);
    }
    // 如果 delta 不以 \n 结尾, 说明是行内片段, 直接输出内联内容(不包块级行容器)
    if (lineFragment.childNodes.length) {
      const op: Op = { insert: EOL };
      const context: SerializeContext = { op, html: lineFragment };
      this.editor.plugin.call(CALLER_TYPE.SERIALIZE, context);
      root.appendChild(context.html);
    }
    return root as T;
  }

  /**
   * 规整行节点
   * - 子插件已产出块级元素则直接使用
   * - 否则用 <p> 包裹内联内容, 作为标准段落行
   * @param html 行内容
   */
  protected normalizeLineNode(html: Node): Node {
    if (isMatchBlockTag(html)) return html;
    const paragraph = document.createElement("p");
    paragraph.appendChild(html);
    return paragraph;
  }
}
