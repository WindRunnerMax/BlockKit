import "./styles/index.scss";

import { hasOwnProperty } from "@block-kit/utils";
import type { ReactBlockContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";

import { ALIGN_KEY } from "./types";

export class AlignXPlugin extends BlockXPlugin {
  public key: string = ALIGN_KEY;

  public setup(): void {}
  public destroy(): void {}

  public renderBlockWrap(context: ReactBlockContext): React.ReactNode {
    const data = context.state.data;
    if (hasOwnProperty(data, ALIGN_KEY)) {
      context.classList.push(`block-kit-x-align-${data[ALIGN_KEY]}`);
    }
    return context.children;
  }
}
