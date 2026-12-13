import type { O } from "@block-kit/utils/dist/es/types";
import type { Block } from "@block-kit/x-json";

import type { BlockState } from "../../state/modules/state";

/** 剪贴板 Block 数据 MIME */
export const TEXT_BLOCK = "application/x-block-kit-block";

/** Block => HTML */
export type SerializeContext = {
  /** 目标块状态 */
  state: BlockState;
  /** 已序列化的 HTML 容器 */
  html: Node;
};

/** HTML => Block */
export type DeserializeContext = {
  /** 当前 HTML 节点 */
  html: Node;
  /** 父 HTML 节点 */
  parent: Node | null;
  /** 已产出的 Block */
  blocks: Block[];
  /** 文件 */
  files?: File[];
};

/** Block[] => Clipboard */
export type CopyContext = {
  /** 待复制的 Block 集合 */
  blocks: Block[];
  /** 序列化结果 */
  html: DocumentFragment;
  /** 额外 MIME */
  extra?: O.Map<string>;
};

/** Clipboard => Block[] */
export type PasteContext = {
  /** 待粘贴的 Block 集合 */
  blocks: Block[];
  /** 剪贴板事件 */
  event: ClipboardEvent;
};
