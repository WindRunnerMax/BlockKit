import { rewriteRemoveChild } from "@block-kit/react";
import { cs } from "@block-kit/utils";
import { useForceUpdate, useMemoFn, useSafeState } from "@block-kit/utils/dist/es/hooks";
import type {
  BlockEditor,
  BlockState,
  ContentChangeEvent,
  Listener,
  SelectionChangeEvent,
} from "@block-kit/x-core";
import {
  EDITOR_EVENT,
  POINT_TYPE,
  X_BLOCK_ID_KEY,
  X_BLOCK_KEY,
  X_BLOCK_TYPE_KEY,
} from "@block-kit/x-core";
import type { FC } from "react";
import React, { useEffect, useRef } from "react";

export type BlockXWrapViewProps = {
  editor: BlockEditor;
  state: BlockState;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  preventSelectionCover?: boolean;
  onRef?: (ref: HTMLElement | null) => void;
};

const BlockXWrapView: FC<BlockXWrapViewProps> = props => {
  const { editor, state, preventSelectionCover } = props;
  const [selected, setSelected] = useSafeState(false);
  const { forceUpdate } = useForceUpdate();
  const flushing = useRef(false);

  /**
   * 设置 Wrap Block DOM 节点
   */
  const setModel = (ref: HTMLElement | null) => {
    if (ref) {
      editor.model.setBlockModel(ref, state);
      rewriteRemoveChild(ref);
    }
    props.onRef && props.onRef(ref);
  };

  /**
   * 监听本块的内容变更: 块属性 (如 type) 是原地修改的, 引用不变,
   * React.memo 的浅比较无法感知, 需主动刷新以更新 data-block-type 等属性
   */
  const onContentChange: Listener<"CONTENT_CHANGE"> = useMemoFn((e: ContentChangeEvent) => {
    if (flushing.current || !e.changes[state.id]) return void 0;
    flushing.current = true;
    Promise.resolve().then(() => {
      flushing.current = false;
      forceUpdate();
    });
  });

  const onSelectionChange = useMemoFn((e: SelectionChangeEvent) => {
    const { current } = e;
    const entry = current && current.map[state.id];
    const isSelected = entry && entry.type === POINT_TYPE.BLOCK;
    setSelected(!!isSelected);
  });

  useEffect(() => {
    editor.event.on(EDITOR_EVENT.CONTENT_CHANGE, onContentChange);
    return () => {
      editor.event.off(EDITOR_EVENT.CONTENT_CHANGE, onContentChange);
    };
  }, [editor.event, onContentChange]);

  useEffect(() => {
    if (preventSelectionCover) return void 0;
    editor.event.on(EDITOR_EVENT.SELECTION_CHANGE, onSelectionChange);
    return () => {
      editor.event.off(EDITOR_EVENT.SELECTION_CHANGE, onSelectionChange);
    };
  }, [editor.event, onSelectionChange, preventSelectionCover]);

  return (
    <div
      key={state.id}
      {...{
        [X_BLOCK_KEY]: true,
        [X_BLOCK_TYPE_KEY]: state.data.type,
        [X_BLOCK_ID_KEY]: state.id,
      }}
      ref={setModel}
      style={props.style}
      className={cs("block-kit-x-block-wrap", props.className, selected && "block-kit-x-selected")}
    >
      {props.children}
      {selected && <div className="block-kit-x-selected-cover" contentEditable={false} />}
    </div>
  );
};

/**
 * Wrap Block Model
 * - 渲染块级节点, 块视图的外部结构
 */
export const BlockXWrapModel = React.memo(BlockXWrapView);
