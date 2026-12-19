import { IconApps } from "@arco-design/web-react/icon";
import type { EventContext } from "@block-kit/utils";
import { Bind } from "@block-kit/utils";
import type { DeserializeContext, SerializeContext } from "@block-kit/x-core";
import { EDITOR_EVENT } from "@block-kit/x-core";
import type { ReactBlockContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";

import type { NavigatorResult } from "../navigator/types";
import { BlockConvert } from "../shared/modules/block-convert";
import { Table } from "./component/table";
import { DEFINE_TABLE_TYPE, TABLE_KEY } from "./types/index";
import { deserializeTable, serializeTable } from "./utils/clipboard";
import { onTableKeydown } from "./utils/keydown";

export class TableXPlugin extends BlockXPlugin {
  public key: string = TABLE_KEY;

  public setup(): void {
    BlockConvert.register(this.editor, TABLE_KEY, DEFINE_TABLE_TYPE);
    this.editor.event.on(EDITOR_EVENT.KEY_DOWN, this.onKeydown, 90);
  }

  public destroy(): void {
    this.editor.event.off(EDITOR_EVENT.KEY_DOWN, this.onKeydown);
  }

  @Bind
  public onKeydown(e: KeyboardEvent, context: EventContext): void {
    onTableKeydown(this.editor, e, context);
  }

  public serialize(context: SerializeContext): boolean {
    if (context.state.type !== TABLE_KEY) return false;
    serializeTable(context);
    return true;
  }

  public deserialize(context: DeserializeContext): boolean {
    return deserializeTable(context);
  }

  public renderNavigator(): NavigatorResult {
    return {
      simple: context => {
        if (context.state.type !== TABLE_KEY) return void 0;
        return { el: <IconApps />, position: "lt" };
      },
    };
  }

  public renderBlock(context: ReactBlockContext): React.ReactNode {
    const state = context.state;
    return <Table state={state}></Table>;
  }
}
