import { getId } from "@block-kit/utils";
import type { DeserializeContext, SerializeContext } from "@block-kit/x-core";
import type { Block } from "@block-kit/x-json";

import type { CellConfig, TableBlockDataType } from "../types/index";
import { TABLE_CELL_KEY, TABLE_KEY } from "../types/index";
import { parseTable } from "./parse";

/**
 * 将表格序列化为 table 节点
 * @param context 序列化上下文
 */
export const serializeTable = (context: SerializeContext) => {
  const state = context.state;
  const data = state.data as TableBlockDataType;
  const [rowSize, colSize] = data.size;
  const table = document.createElement("table");
  const tbody = document.createElement("tbody");
  let flatIndex = 0;
  for (let r = 0; r < rowSize; r++) {
    const tr = document.createElement("tr");
    for (let c = 0; c < colSize; c++) {
      const cell = state.children[flatIndex];
      const config: CellConfig = data.config[flatIndex] || {};
      flatIndex++;
      const td = document.createElement("td");
      config.colSpan && config.colSpan > 1 && td.setAttribute("colspan", String(config.colSpan));
      config.rowSpan && config.rowSpan > 1 && td.setAttribute("rowspan", String(config.rowSpan));
      config.width && td.setAttribute("width", String(config.width));
      if (cell) {
        const texts: string[] = [];
        for (const textState of cell.children) {
          for (const op of textState.data.delta || []) {
            if (typeof op.insert === "string") texts.push(op.insert);
          }
        }
        td.appendChild(document.createTextNode(texts.join("")));
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  context.html.appendChild(table);
};

/**
 * 将表格节点反序列化为 Block 集合
 * - 表格块 + 单元格块 + 文本块三层结构
 * @param context 反序列化上下文
 */
export const deserializeTable = (context: DeserializeContext) => {
  const node = context.html;
  if (!(node instanceof Element)) return false;
  if (node.tagName.toLowerCase() !== "table") return false;
  const { size, config, texts } = parseTable(node);
  if (!texts.length) return false;
  const tableId = getId(20);
  const cellIds: string[] = [];
  const tableBlock: Block = {
    id: tableId,
    version: 1,
    data: {
      parent: "",
      type: TABLE_KEY,
      size,
      config,
      children: cellIds,
    } as unknown as TableBlockDataType & { parent: string; children: string[] },
  };
  context.blocks.push(tableBlock);
  for (const text of texts) {
    const cellId = getId(20);
    const textId = getId(20);
    cellIds.push(cellId);
    context.blocks.push({
      id: cellId,
      version: 1,
      data: { parent: tableId, type: TABLE_CELL_KEY, children: [textId] },
    });
    context.blocks.push({
      id: textId,
      version: 1,
      data: {
        parent: cellId,
        type: "text",
        delta: text ? [{ insert: text }] : [],
        children: [],
      },
    });
  }
  tableBlock.data.children = cellIds;
  return true;
};
