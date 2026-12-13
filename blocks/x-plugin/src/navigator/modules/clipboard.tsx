import { IconCopy } from "@arco-design/web-react/icon";

import type { NavigatorPlugin } from "../types";

/**
 * 剪贴板菜单插件
 * - 复制当前选区内容到剪贴板
 */
export const ClipboardNavPlugin: NavigatorPlugin = {
  renderNavigator: () => ({
    menu: context => {
      const { editor, closePopup, restoreSelection } = context;
      const readonly = editor.state.isReadonly();
      const onCopy = () => {
        if (readonly) return void 0;
        restoreSelection();
        editor.clipboard.copy();
        closePopup();
      };
      return (
        <div
          key="clipboard"
          className={`block-kit-x-nav-menu${readonly ? " block-kit-x-nav-menu-disabled" : ""}`}
          onClick={onCopy}
        >
          <IconCopy />
          复制内容
        </div>
      );
    },
  }),
};
