import type { Block } from "@block-kit/x-json";

/**
 * 获取块的文本内容
 * @param block 块数据
 */
export const getBlockText = (block: Block): string => {
  const delta = block.data.delta;
  if (!delta) return "";
  const texts: string[] = [];
  for (const op of delta) {
    if (typeof op.insert === "string") {
      texts.push(op.insert);
    }
  }
  return texts.join("");
};

/**
 * 创建文本块数据
 * @param text 文本内容
 */
export const createTextData = (text: string) => ({
  type: "text" as const,
  parent: "",
  delta: text ? [{ insert: text }] : [],
  children: [],
});
