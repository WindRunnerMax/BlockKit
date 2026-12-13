import { isDOMElement, isDOMText } from "@block-kit/utils";

/** 块结构标记 */
export const BLOCK_TAG_NAME = [
  "p",
  "div",
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "canvas",
  "center",
  "dd",
  "details",
  "dialog",
  "dir",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "hr",
  "html",
  "iframe",
  "legend",
  "li",
  "main",
  "menu",
  "nav",
  "ol",
  "output",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
  "video",
];

/** 块结构标记集合, 用于 O(1) 判定 */
export const BLOCK_TAG_SET = new Set(BLOCK_TAG_NAME);

/**
 * 匹配 HTML 标签
 * @param node 节点
 * @param key 标签名
 */
export const isMatchHTMLTag = (node: Node, key: string) => {
  return isDOMElement(node) && node.tagName.toLowerCase() === key.toLowerCase();
};

/**
 * 是否匹配块级标签
 * @param node 节点
 */
export const isMatchBlockTag = (node: Node) => {
  if (!isDOMElement(node)) return false;
  return BLOCK_TAG_SET.has(node.tagName.toLowerCase());
};

/**
 * 获取节点文本内容
 * @param node 节点
 */
export const getTextContent = (node: Node): string => {
  if (isDOMText(node)) {
    return node.textContent || "";
  }
  let text = "";
  node.childNodes.forEach(child => {
    text += getTextContent(child);
  });
  return text;
};

/**
 * 序列化 HTML 到文本
 * @param node 节点
 * @param clone 是否克隆节点
 */
export const serializeHTML = (node: Node, clone = false): string => {
  const el = document.createElement("div");
  el.appendChild(clone ? node.cloneNode(true) : node);
  return el.innerHTML;
};

/**
 * 获取节点的纯文本内容
 * - 块级元素之间以换行符分隔
 * @param node 节点
 */
export const getFragmentText = (node: Node): string => {
  const texts: string[] = [];
  node.childNodes.forEach(child => {
    const text = getTextContent(child);
    texts.push(isMatchBlockTag(child) ? text : text);
  });
  return texts.join("\n");
};
