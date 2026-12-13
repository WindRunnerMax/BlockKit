import type { Blocks } from "../types/block";

/**
 * 创建 Block 树遍历器 [DFS]
 * - 返回的节点数据会包含 root 起始节点
 * @param blocks Block 数据集合
 * @param rootId 根节点 ID
 */
export function* createBlockTreeWalker<T extends Blocks>(
  blocks: T,
  rootId: string
): Generator<T[string]> {
  type BlockLike = T[string];
  const visited = new Set<string>();
  const stack: string[] = [rootId];
  while (stack.length > 0) {
    const nodeId = stack.pop();
    if (!nodeId || visited.has(nodeId) || !blocks[nodeId]) {
      continue;
    }
    const node = blocks[nodeId];
    visited.add(nodeId);
    yield node as BlockLike;
    const children = node.data.children || [];
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push(children[i]);
    }
  }
}

/**
 * 创建 Block 树遍历器 [BFS]
 * - 返回的节点数据会包含 root 起始节点
 * @param blocks Block 数据集合
 * @param rootId 根节点 ID
 */
export function* createBlockTreeWalkerBFS<T extends Blocks>(
  blocks: T,
  rootId: string
): Generator<T[string]> {
  type BlockLike = T[string];
  const visited = new Set<string>();
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const nodeId = queue.shift();
    const node = nodeId && blocks[nodeId];
    if (!nodeId || !node || visited.has(nodeId)) {
      continue;
    }
    visited.add(nodeId);
    yield node as BlockLike;
    const children = node.data.children || [];
    for (const childId of children) {
      queue.push(childId);
    }
  }
}
