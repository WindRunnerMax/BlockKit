import { IconCopy } from "@arco-design/web-react/icon";

import { NavMenuItem } from "../components/nav-menu";
import type { NavigatorPlugin } from "../types";

/**
 * 剪贴板菜单插件 (可选, 默认插件已包含复制/剪切)
 * - 复制当前选区内容到剪贴板
 */
export const ClipboardNavPlugin: NavigatorPlugin = {
  renderNavigator: () => ({
    menu: context => {
      const { editor, closePopup, restoreSelection } = context;
      const readonly = editor.state.isReadonly();
      if (readonly) return null;
      const onCopy = () => {
        restoreSelection();
        editor.clipboard.copy();
        closePopup();
      };
      return <NavMenuItem icon={<IconCopy />} text="复制内容" onClick={onCopy} />;
    },
  }),
};
