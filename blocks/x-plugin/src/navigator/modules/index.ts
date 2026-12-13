import type { NavigatorPlugin } from "../types";
import { BlockActionNavPlugin } from "./actions-menu";

/**
 * 默认 Navigator 插件集合
 * - 块操作菜单(含复制/剪切)由 BlockActionNavPlugin 统一渲染
 */
export const DEFAULT_NAV_PLUGINS: NavigatorPlugin[] = [BlockActionNavPlugin];
