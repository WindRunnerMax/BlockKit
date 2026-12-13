/**
 * 单元格配置
 */
export type TableCellConfig = {
  /** 宽度 */
  width?: number;
  /** 列合并 */
  colSpan?: number;
  /** 行合并 */
  rowSpan?: number;
};

/**
 * 表格解析结果
 */
export type ParsedTable = {
  /** 行列数 */
  size: [number, number];
  /** 单元格配置 */
  config: TableCellConfig[];
  /** 单元格文本 */
  texts: string[];
};

/**
 * 解析表格 DOM 为行列数据
 * - 支持 rowSpan / colSpan, 被合并覆盖的位置按空文本占位
 * @param node 表格节点
 */
export const parseTable = (node: Element): ParsedTable => {
  const rows = Array.from(node.querySelectorAll("tr"));
  const cells: Array<{ text: string; config: TableCellConfig }> = [];
  let maxCol = 0;
  for (const row of rows) {
    const rowCells = Array.from(row.querySelectorAll("td, th"));
    let colCount = 0;
    for (const cell of rowCells) {
      const colSpan = Number(cell.getAttribute("colspan") || 1) || 1;
      const rowSpan = Number(cell.getAttribute("rowspan") || 1) || 1;
      const width = Number(cell.getAttribute("width") || 0);
      const config: TableCellConfig = {};
      colSpan > 1 && (config.colSpan = colSpan);
      rowSpan > 1 && (config.rowSpan = rowSpan);
      width > 0 && (config.width = width);
      cells.push({ text: cell.textContent || "", config });
      colCount += colSpan;
    }
    maxCol = Math.max(maxCol, colCount);
  }
  const rowSize = rows.length;
  const colSize = Math.max(maxCol, 1);
  // 按网格占位, 被合并覆盖的位置保留空文本
  const grid: Array<Array<{ text: string; config: TableCellConfig } | null>> = Array.from(
    { length: rowSize },
    () => Array<null>(colSize).fill(null)
  );
  let cellIndex = 0;
  for (let r = 0; r < rowSize; r++) {
    for (let c = 0; c < colSize; c++) {
      if (grid[r][c]) continue;
      const item = cells[cellIndex++];
      if (!item) continue;
      const colSpan = item.config.colSpan || 1;
      const rowSpan = item.config.rowSpan || 1;
      for (let i = 0; i < rowSpan && r + i < rowSize; i++) {
        for (let k = 0; k < colSpan && c + k < colSize; k++) {
          if (!grid[r + i][c + k]) {
            grid[r + i][c + k] = i === 0 && k === 0 ? item : { text: "", config: {} };
          }
        }
      }
    }
  }
  const config: TableCellConfig[] = [];
  const texts: string[] = [];
  for (let r = 0; r < rowSize; r++) {
    for (let c = 0; c < colSize; c++) {
      const item = grid[r][c] || { text: "", config: {} };
      config.push(item.config);
      texts.push(item.text);
    }
  }
  return { size: [rowSize, colSize], config, texts };
};
