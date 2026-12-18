import { Priority } from "@block-kit/x-core";
import type { ReactBlockWrapContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";
import type { ReactNode } from "react";

import { NavTrigger } from "./components/nav-trigger";
import { DEFAULT_NAV_PLUGINS } from "./modules";
import type { NavigatorOptions, NavigatorPlugin } from "./types";
import { NAVIGATOR_KEY } from "./types";

export class NavigatorXPlugin extends BlockXPlugin {
  public key: string = NAVIGATOR_KEY;
  public plugins: NavigatorPlugin[];
  public options: NavigatorOptions;

  public constructor(options: NavigatorOptions = {}) {
    super();
    this.options = options;
    const custom = options.plugins || [];
    const enableDefault = options.enableDefault !== false;
    this.plugins = enableDefault ? [...DEFAULT_NAV_PLUGINS, ...custom] : custom;
  }

  public setup(): void {}
  public destroy(): void {}

  @Priority(9999999)
  public renderBlockWrap(context: ReactBlockWrapContext): ReactNode {
    return (
      <NavTrigger
        editor={this.editor}
        context={context}
        plugins={this.plugins}
        options={this.options}
      >
        {context.children}
      </NavTrigger>
    );
  }
}
