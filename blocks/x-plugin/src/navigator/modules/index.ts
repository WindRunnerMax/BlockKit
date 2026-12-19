import type { NavigatorPlugin } from "../types";
import { BlockActionNavPlugin } from "./actions-menu";
import { EmptyLineNavPlugin } from "./empty-line";

/** 默认 Navigator 插件集合 */
export const DEFAULT_NAV_PLUGINS: NavigatorPlugin[] = [BlockActionNavPlugin, EmptyLineNavPlugin];
