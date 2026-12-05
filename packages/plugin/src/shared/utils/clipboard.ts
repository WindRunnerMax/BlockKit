import type { DeserializeContext, SerializeContext } from "@block-kit/core";
import { isMatchBlockTag, NODE_KEY } from "@block-kit/core";
import type { AttributeMap, Delta } from "@block-kit/delta";
import { EOL } from "@block-kit/delta";
import { isDOMElement } from "@block-kit/utils";

/**
 * 创建带节点标记的行元素
 * @param tagName
 */
export const createLineNode = (tagName = "div"): HTMLElement => {
  const element = document.createElement(tagName);
  element.setAttribute(NODE_KEY, "true");
  return element;
};

/**
 * 判断是否为文档片段
 * @param node
 */
export const isFragment = (node: Node): node is DocumentFragment => {
  return node.nodeType === Node.DOCUMENT_FRAGMENT_NODE;
};

/**
 * 将上下文中的内容包裹为行元素
 * - 若 html 已是元素则直接返回该元素(仅设置 NODE_KEY)
 * - 否则创建新的块级元素并包裹当前 html
 * @param context
 * @param tagName
 */
export const ensureLineNode = (context: SerializeContext, tagName = "div"): HTMLElement => {
  const { html } = context;
  if (isDOMElement(html)) {
    html.setAttribute(NODE_KEY, "true");
    return html as HTMLElement;
  }
  const element = createLineNode(tagName);
  element.appendChild(html);
  context.html = element;
  return element;
};

/**
 * 将行元素替换为指定标签
 * - 迁移子节点与 style, 避免标签嵌套冲突
 * @param context
 * @param tagName
 */
export const replaceLineTag = (context: SerializeContext, tagName: string): HTMLElement => {
  const { html } = context;
  const element = createLineNode(tagName);
  if (isDOMElement(html)) {
    const style = html.getAttribute("style");
    style && element.setAttribute("style", style);
    // 迁移子节点, 而非直接包裹元素本身
    Array.from(html.childNodes).forEach(child => element.appendChild(child));
  } else {
    element.appendChild(html);
  }
  context.html = element;
  return element;
};

/**
 * 获取 html 对应的元素
 * @param html
 */
export const getElement = (html: Node): HTMLElement | null => {
  return isDOMElement(html) ? (html as HTMLElement) : null;
};

/**
 * 读取元素样式值
 * @param node
 * @param prop
 */
export const getStyleValue = (node: Node, prop: string): string => {
  const element = getElement(node);
  if (!element) return "";
  return element.style.getPropertyValue(prop) || "";
};

/**
 * 读取 data 属性值
 * @param node
 * @param key
 */
export const getDataAttr = (node: Node, key: string): string | null => {
  const element = getElement(node);
  return element ? element.getAttribute(`data-${key}`) : null;
};

/**
 * 设置 data 属性值
 * @param element
 * @param key
 * @param value
 */
export const setDataAttr = (element: HTMLElement, key: string, value: string): void => {
  element.setAttribute(`data-${key}`, value);
};

/**
 * 判断节点是否为行容器
 * - 块级标签或带有 NODE_KEY 的元素视为行容器
 * - 用于行级标记反序列化时避免误读内联元素
 * @param node
 */
export const isLineContainer = (node: Node): boolean => {
  if (!isDOMElement(node)) return false;
  const element = node as HTMLElement;
  return isMatchBlockTag(element) || element.hasAttribute(NODE_KEY);
};

/**
 * 转数字, 非法值回退
 * @param value
 * @param fallback
 */
export const toNumber = (value: string | null, fallback: number): number => {
  if (value === null || value === "") return fallback;
  const num = Number(value);
  return Number.isNaN(num) ? fallback : num;
};

/**
 * 读取行节点的列表类型
 * @param node
 */
export const getLineListType = (node: Node): string | null => {
  return getDataAttr(node, "list");
};

/**
 * 读取行节点的缩进层级
 * @param node
 */
export const getLineIndentLevel = (node: Node): number => {
  const level = getDataAttr(node, "indent-level");
  return toNumber(level, 0);
};

/**
 * 合并类型 => 容器标签映射
 * - key: 行合并类型(如列表的 bullet/order, 或自定义合并场景的类型)
 * - value: 对应容器标签(如 ul/ol)
 */
export type MergeTagMap = Record<string, string>;

/**
 * 每个编辑器实例对应的合并类型映射缓存
 * - 以 Editor 为 key 的 WeakMap, 实例销毁可被回收
 * - 懒注册: 插件构造时首次调用才写入
 */
const MERGE_TAGS = new WeakMap<object, MergeTagMap>();

/**
 * 懒注册行合并类型
 * - 插件构造时调用, 声明自身合并类型与容器标签
 * - 仅首次注册该 editor 时创建映射, 后续复用
 * @param editor 编辑器实例
 * @param type 合并类型(如 bullet/order)
 * @param tag 容器标签(如 ul/ol)
 */
export const registerMergeTag = (editor: object, type: string, tag: string): void => {
  let map = MERGE_TAGS.get(editor);
  if (!map) {
    map = {};
    MERGE_TAGS.set(editor, map);
  }
  map[type] = tag;
};

/**
 * 获取指定编辑器已注册的合并类型映射
 * @param editor 编辑器实例
 */
export const getMergeTags = (editor: object): MergeTagMap => {
  return MERGE_TAGS.get(editor) || {};
};

/**
 * 合并相邻列表行节点为真正的嵌套列表结构
 * - 单行序列化时不确定后续行, 因此在 WILL_SET_CLIPBOARD 阶段统一合并
 * - 依据缩进层级构建嵌套的 ul/ol
 * - 仅合并 typeTags 中声明的类型(即已注册的列表插件), 其余行原样保留
 * - 幂等: 合并后行节点变为 li(无 data-list), 重复调用不会重复合并
 * @param root 已序列化的根节点
 * @param typeTags 需要合并的列表类型及其标签映射
 */
export const mergeListLines = (root: Node, typeTags: MergeTagMap): void => {
  const topNodes = Array.from(root.childNodes) as HTMLElement[];
  // 幂等短路: 已无待合并的列表行时直接返回(避免第二个列表插件重复合并)
  const hasListLine = topNodes.some(
    node => isDOMElement(node) && !!typeTags[getLineListType(node) as string]
  );
  if (!hasListLine) return;
  const next = document.createDocumentFragment();
  // 栈结构维护当前打开的多层列表容器, 每层持有类型/层级/list 与其最近创建的 li
  const stack: { type: string; level: number; list: HTMLElement; item: HTMLElement }[] = [];
  // 创建 li 并挂到指定 list
  const createItem = (list: HTMLElement): HTMLElement => {
    // li 自身为块级标签, 无需额外 NODE_KEY(节省 DOM 属性写入)
    const li = document.createElement("li");
    list.appendChild(li);
    return li;
  };
  // 将已打开的列表落盘并清空栈
  const flush = () => {
    if (stack.length) {
      next.appendChild(stack[0].list);
      stack.length = 0;
    }
  };
  // 将行节点内容迁移到 li, 并展开内层行包装 div
  const appendContent = (source: Node, item: HTMLElement) => {
    // 逐个子节点迁移, 避免 Array.from 数组拷贝
    let child = source.firstChild;
    while (child) {
      const nextChild = child.nextSibling;
      // 展开行级包装 div(如 indent/align 创建的 div[data-node]), 避免 li 内嵌套多余 div
      if (
        isDOMElement(child) &&
        (child as HTMLElement).tagName.toLowerCase() === "div" &&
        (child as HTMLElement).hasAttribute(NODE_KEY)
      ) {
        appendContent(child, item);
      } else {
        item.appendChild(child);
      }
      child = nextChild;
    }
  };
  for (const node of topNodes) {
    const listType = isDOMElement(node) ? getLineListType(node) : null;
    // 未声明该类型(未注册对应插件), 先收尾已打开列表再原样追加
    const tagName = listType ? typeTags[listType] : undefined;
    if (!listType || !tagName) {
      flush();
      next.appendChild(node);
      continue;
    }
    const level = getLineIndentLevel(node);
    // 移除旧列表栈中层级过高或类型不同的容器
    while (
      stack.length &&
      (stack[stack.length - 1].level > level ||
        (stack[stack.length - 1].level === level && stack[stack.length - 1].type !== listType))
    ) {
      stack.pop();
    }
    const top = stack[stack.length - 1];
    if (!top || top.level < level) {
      // 需要打开一个更深层级的新列表, 挂到上一级 li 内
      // ul/ol 自身为块级标签, 无需额外 NODE_KEY
      const list = document.createElement(tagName);
      if (tagName === "ol") {
        const start = node.getAttribute("data-list-start");
        start && list.setAttribute("start", start);
      }
      if (top) {
        top.item.appendChild(list);
      } else {
        next.appendChild(list);
      }
      const item = createItem(list);
      stack.push({ type: listType, level, list, item });
      // 迁移行节点的子内容到新建的 li
      appendContent(node, item);
      continue;
    }
    // 同一层级新增一行: 在当前层级 list 下新建 li
    const item = createItem(top.list);
    top.item = item;
    appendContent(node, item);
  }
  // 清空原节点后整体挂载合并结果
  // 逐个从头部移除子节点, 在 jsdom 下比 replaceChildren 更快
  while (root.firstChild) {
    root.removeChild(root.firstChild);
  }
  root.appendChild(next);
};

/**
 * 统计节点所处列表的嵌套层级
 * - 从当前节点向上遍历, 每经过一个 ul/ol 层级 +1
 * @param node
 */
export const countListLevel = (node: Node | null): number => {
  let level = 0;
  let current: Node | null = node;
  while (current) {
    if (isDOMElement(current)) {
      const tagName = (current as HTMLElement).tagName.toLowerCase();
      if (tagName === "ul" || tagName === "ol") {
        level++;
      }
    }
    current = current.parentNode;
  }
  return level;
};

/**
 * 判断节点是否为列表容器
 * @param node
 */
export const isListContainer = (node: Node): boolean => {
  if (!isDOMElement(node)) return false;
  const tagName = (node as HTMLElement).tagName.toLowerCase();
  return tagName === "ul" || tagName === "ol";
};

/**
 * 递归解析列表容器为连续的列表行
 * - 每一行输出 insert(text).insertEOL(lineAttributes)
 * - 嵌套列表依据缩进层级展开为后续行
 * @param list 列表容器 ul/ol
 * @param delta 目标 delta
 * @param level 当前缩进层级
 * @param listType 列表类型 bullet/order
 * @param parseInline 行内内容解析(将 DOM 片段转为 delta 行内容)
 */
export const deserializeList = (
  list: HTMLElement,
  delta: Delta,
  level: number,
  listType: string,
  parseInline: (inline: Node[]) => Delta
): void => {
  const tagName = list.tagName.toLowerCase();
  const isOrder = tagName === "ol";
  const start = isOrder ? toNumber(list.getAttribute("start"), 1) : 1;
  let index = 0;
  Array.from(list.children).forEach(child => {
    if (!isDOMElement(child) || (child as HTMLElement).tagName.toLowerCase() !== "li") return;
    const li = child as HTMLElement;
    // 收集本行的行内内容, 嵌套列表单独处理
    const inlineNodes: Node[] = [];
    const nestedLists: HTMLElement[] = [];
    Array.from(li.childNodes).forEach(node => {
      if (isListContainer(node)) {
        nestedLists.push(node as HTMLElement);
      } else {
        inlineNodes.push(node);
      }
    });
    // 行内内容
    const inline = parseInline(inlineNodes);
    inline.ops.forEach(op => delta.push(op));
    // 行级属性
    const attributes: AttributeMap = { [LIST_TYPE_KEY]: listType };
    level && (attributes[INDENT_LEVEL_KEY] = String(level));
    if (isOrder) {
      attributes[LIST_START_KEY] = String(start + index);
    }
    delta.insertEOL(attributes);
    index++;
    // 递归展开嵌套列表
    nestedLists.forEach(nested => deserializeList(nested, delta, level + 1, listType, parseInline));
  });
};

/** 列表类型 key */
const LIST_TYPE_KEY = "list";
/** 列表起始序号 key */
const LIST_START_KEY = "list-start";
/** 缩进层级 key */
const INDENT_LEVEL_KEY = "indent-level";

export { EOL, isDOMElement, NODE_KEY };
export type { DeserializeContext, SerializeContext };
