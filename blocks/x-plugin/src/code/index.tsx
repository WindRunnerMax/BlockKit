import { IconCodeSquare } from "@arco-design/web-react/icon";
import { Delta } from "@block-kit/delta";
import { preventContextEvent } from "@block-kit/plugin";
import type { EditorPlugin } from "@block-kit/react";
import type { EventContext } from "@block-kit/utils";
import { Bind, getId, isKeyCode, KEY_CODE } from "@block-kit/utils";
import type {
  CreateTextEditorContext,
  DeserializeContext,
  SerializeContext,
} from "@block-kit/x-core";
import type { TextEditor } from "@block-kit/x-core";
import { EDITOR_EVENT } from "@block-kit/x-core";
import { Entry } from "@block-kit/x-core";
import type { ReactBlockContext } from "@block-kit/x-react";
import { BlockXPlugin } from "@block-kit/x-react";

import type { NavigatorResult } from "../navigator/types";
import { BlockConvert } from "../shared/modules/block-convert";
import { getBlockText } from "../shared/utils/clipboard";
import { createComplexTextEditor, getBasicTextEditorPlugins } from "../shared/utils/text";
import { CodeHLPlugin } from "./modules/hl-plugin";
import { CODE_KEY, DEFINE_CODE_TYPE } from "./types";
import { CodeBlock } from "./view/code-block";

export class CodeXPlugin extends BlockXPlugin {
  public key: string = CODE_KEY;

  public setup(): void {
    BlockConvert.register(this.editor, CODE_KEY, DEFINE_CODE_TYPE);
    this.editor.event.on(EDITOR_EVENT.KEY_DOWN, this.onKeydown);
  }

  public destroy(): void {
    this.editor.event.off(EDITOR_EVENT.KEY_DOWN, this.onKeydown);
  }

  public serialize(context: SerializeContext): boolean {
    const state = context.state;
    if (state.type !== CODE_KEY) return false;
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.appendChild(document.createTextNode(getBlockText(state.toBlock())));
    pre.appendChild(code);
    context.html.appendChild(pre);
    return true;
  }

  public deserialize(context: DeserializeContext): boolean {
    const node = context.html;
    if (!(node instanceof Element)) return false;
    if (node.tagName.toLowerCase() !== "pre") return false;
    const text = node.textContent || "";
    context.blocks.push({
      id: getId(20),
      version: 1,
      data: {
        parent: "",
        type: CODE_KEY,
        delta: text ? [{ insert: text }] : [],
        children: [],
      },
    });
    return true;
  }

  @Bind
  public onKeydown(e: KeyboardEvent, context: EventContext): void {
    if (!isKeyCode(e, KEY_CODE.ENTER) || e.isComposing) return void 0;
    const sel = this.editor.selection.get();
    const first = sel && sel.length === 1 && sel.at(0);
    if (!first || Entry.isBlock(first)) return void 0;
    const id = first.id;
    const state = this.editor.state.getBlock(id);
    if (!state || state.type !== CODE_KEY) return void 0;
    const delta = new Delta().retain(first.start).delete(first.len).insertEOL();
    const change = this.editor.perform.atom.updateText(id, delta);
    this.editor.state.apply([change]);
    preventContextEvent(e, context);
  }

  public willCreateTextEditor(context: CreateTextEditorContext): TextEditor {
    return createComplexTextEditor(context, {
      registerHook: (): EditorPlugin[] => [...getBasicTextEditorPlugins(), new CodeHLPlugin()],
    });
  }

  public renderNavigator(): NavigatorResult {
    return {
      icon: context => {
        if (context.state.type !== CODE_KEY) return void 0;
        return { el: <IconCodeSquare />, position: "lt" };
      },
    };
  }

  public renderBlock(context: ReactBlockContext): React.ReactNode {
    return <CodeBlock editor={this.editor} context={context}></CodeBlock>;
  }
}
