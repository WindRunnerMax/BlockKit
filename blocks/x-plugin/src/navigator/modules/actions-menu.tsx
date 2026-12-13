import {
  IconApps,
  IconArrowFall,
  IconArrowRise,
  IconCodeSquare,
  IconCopy,
  IconDelete,
  IconH1,
  IconH2,
  IconH3,
  IconObliqueLine,
  IconOrderedList,
  IconPlus,
  IconQuote,
  IconRight,
  IconUnorderedList,
} from "@arco-design/web-react/icon";
import type { BlockModule } from "@block-kit/x-json";

import { BULLET_KEY } from "../../bullet/types";
import { CODE_KEY } from "../../code/types";
import { HEADING_KEY } from "../../heading/types";
import { ORDERED_KEY } from "../../ordered/types";
import { QUOTE_KEY } from "../../quote/types";
import { Trigger } from "../../shared/component/trigger";
import { TABLE_KEY } from "../../table/types";
import { TEXT_KEY } from "../../text/types";
import type { NavigatorContext, NavigatorPlugin } from "../types";
import {
  canConvertTo,
  canMoveDown,
  canMoveUp,
  convertBlock,
  deleteBlock,
  insertBelow,
  moveBlockDown,
  moveBlockUp,
} from "./actions";

/** signal 区图标按钮配置 */
type SignalItem = {
  key: string;
  icon: React.ReactNode;
  type: keyof BlockModule;
  level?: string;
};

/** banner 区菜单项配置 */
type BannerItem = {
  key: string;
  icon: React.ReactNode;
  text: string;
  type: keyof BlockModule;
};

/** 可转换的块类型 */
const SIGNAL_ITEMS: SignalItem[] = [
  { key: "text", icon: <IconObliqueLine />, type: TEXT_KEY },
  { key: "h1", icon: <IconH1 />, type: HEADING_KEY, level: "h1" },
  { key: "h2", icon: <IconH2 />, type: HEADING_KEY, level: "h2" },
  { key: "h3", icon: <IconH3 />, type: HEADING_KEY, level: "h3" },
  { key: "quote", icon: <IconQuote />, type: QUOTE_KEY },
  { key: "bullet", icon: <IconUnorderedList />, type: BULLET_KEY },
  { key: "ordered", icon: <IconOrderedList />, type: ORDERED_KEY },
];

/** 可插入的块类型 */
const BANNER_ITEMS: BannerItem[] = [
  { key: "text", icon: <IconObliqueLine />, text: "文本", type: TEXT_KEY },
  { key: "heading", icon: <IconH1 />, text: "标题", type: HEADING_KEY },
  { key: "quote", icon: <IconQuote />, text: "引用块", type: QUOTE_KEY },
  { key: "bullet", icon: <IconUnorderedList />, text: "无序列表", type: BULLET_KEY },
  { key: "ordered", icon: <IconOrderedList />, text: "有序列表", type: ORDERED_KEY },
  { key: "code", icon: <IconCodeSquare />, text: "代码块", type: CODE_KEY },
  { key: "table", icon: <IconApps />, text: "表格", type: TABLE_KEY },
];

/**
 * 渲染 signal 区图标按钮
 * @param props 配置
 */
const SignalMenu = (props: { icon: React.ReactNode; disabled?: boolean; onClick: () => void }) => (
  <div
    className={`block-kit-x-nav-signal-menu${
      props.disabled ? " block-kit-x-nav-signal-menu-disabled" : ""
    }`}
    onClick={props.disabled ? void 0 : props.onClick}
  >
    {props.icon}
  </div>
);

/**
 * 渲染 banner 区菜单项
 * @param props 配置
 */
const BannerMenu = (props: {
  icon: React.ReactNode;
  text: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <div
    className={`block-kit-x-nav-menu${props.danger ? " block-kit-x-nav-menu-danger" : ""}${
      props.disabled ? " block-kit-x-nav-menu-disabled" : ""
    }`}
    onClick={props.disabled ? void 0 : props.onClick}
  >
    <span className="block-kit-x-nav-menu-icon">{props.icon}</span>
    <span className="block-kit-x-nav-menu-name">{props.text}</span>
  </div>
);

/**
 * 块操作菜单插件
 * - signal 区: 块类型转换(图标按钮)
 * - banner 区: 复制 / 剪切 / 上移 / 下移 / 删除 / 在下方添加
 */
export const BlockActionNavPlugin: NavigatorPlugin = {
  __PRIORITY__renderNavigator: 999,
  renderNavigator: () => ({
    menu: (context: NavigatorContext) => {
      const { editor, state, closePopup, restoreSelection } = context;
      const readonly = editor.state.isReadonly();
      const run = (action: () => void) => {
        action();
        closePopup();
      };
      const onCopy = () => {
        restoreSelection();
        editor.clipboard.copy();
        closePopup();
      };
      const onCut = () => {
        restoreSelection();
        editor.clipboard.cut();
        closePopup();
      };
      const onConvert = (type: keyof BlockModule, level?: string) => {
        convertBlock(editor, state, type, level ? { level } : void 0);
        closePopup();
      };
      const onInsert = (type: keyof BlockModule) => {
        insertBelow(editor, state, type);
        closePopup();
      };

      return (
        <div className="block-kit-x-nav-trigger-menu" key="actions">
          <div className="block-kit-x-nav-signal-menus">
            {SIGNAL_ITEMS.map(item => (
              <SignalMenu
                key={item.key}
                icon={item.icon}
                disabled={readonly || !canConvertTo(state, item.type)}
                onClick={() => onConvert(item.type, item.level)}
              />
            ))}
          </div>
          <div className="block-kit-x-nav-divider" />
          <div className="block-kit-x-nav-banner-menus">
            <BannerMenu icon={<IconCopy />} text="复制" disabled={readonly} onClick={onCopy} />
            <BannerMenu
              icon={<IconObliqueLine />}
              text="剪切"
              disabled={readonly}
              onClick={onCut}
            />
            <BannerMenu
              icon={<IconArrowRise />}
              text="上移"
              disabled={readonly || !canMoveUp(state)}
              onClick={() => run(() => moveBlockUp(editor, state))}
            />
            <BannerMenu
              icon={<IconArrowFall />}
              text="下移"
              disabled={readonly || !canMoveDown(state)}
              onClick={() => run(() => moveBlockDown(editor, state))}
            />
            <BannerMenu
              icon={<IconDelete />}
              text="删除"
              danger
              disabled={readonly}
              onClick={() => run(() => deleteBlock(editor, state))}
            />
            <div className="block-kit-x-nav-divider" />
            <Trigger
              popupClassName="block-kit-x-nav-trigger-inset"
              position="right"
              popupAlign={{ top: 0, left: 10 }}
              popup={() => (
                <div className="block-kit-x-nav-menus" onMouseDown={e => e.preventDefault()}>
                  {BANNER_ITEMS.map(item => (
                    <BannerMenu
                      key={item.key}
                      icon={item.icon}
                      text={item.text}
                      onClick={() => onInsert(item.type)}
                    />
                  ))}
                </div>
              )}
            >
              <div className="block-kit-x-nav-menu block-kit-x-nav-menu-more">
                <span className="block-kit-x-nav-menu-icon">
                  <IconPlus />
                </span>
                <span className="block-kit-x-nav-menu-name">在下方添加</span>
                <span className="block-kit-x-nav-menu-suffix">
                  <IconRight />
                </span>
              </div>
            </Trigger>
          </div>
        </div>
      );
    },
  }),
};
