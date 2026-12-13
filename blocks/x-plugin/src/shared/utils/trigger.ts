import type React from "react";

export const getPopupPosition = (
  rect: React.MutableRefObject<DOMRect | null>,
  position: "left" | "lt" | "right",
  container: HTMLElement,
  popupAlign?: { top: number; left: number }
): React.CSSProperties => {
  if (!rect.current) return { left: -999, top: -999 };
  const offsetLeft = popupAlign ? popupAlign.left : 0;
  const offsetTop = popupAlign ? popupAlign.top : 0;
  const box = rect.current;
  // right 时以触发元素右侧为基准, 其余以左侧为基准
  const left = (position === "right" ? box.right : box.left) + offsetLeft;
  let top = box.top + offsetTop;
  // 处理 position 位置
  if (position === "left" || position === "right") {
    top = top + box.height / 2;
  }
  // 处理 container 容器偏移量
  if (container === document.body) {
    top = top + document.documentElement.scrollTop;
  } else {
    top = top - container.scrollTop;
  }
  // 处理 transform 位置变换
  const TRANSFORM = {
    lt: `translate(-100%, 0)`,
    left: `translate(-100%, -50%)`,
    right: `translate(0, -50%)`,
  };
  return {
    top: top,
    left: left,
    transform: TRANSFORM[position],
  };
};
