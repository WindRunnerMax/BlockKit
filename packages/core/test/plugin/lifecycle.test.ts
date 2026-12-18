import { Bind } from "@block-kit/utils";

import type { CopyContext } from "../../src/index";
import { CALLER_TYPE, CorePlugin, Editor, EDITOR_EVENT } from "../../src/index";

describe("plugin lifecycle and event binding", () => {
  it("plugin lifecycle setup and destroy", () => {
    const editor = new Editor();
    const setup = jest.fn();
    const destroy = jest.fn();
    class LifeCyclePlugin extends CorePlugin {
      public key = "lifecycle";
      public setup(): void {
        setup(this.editor);
      }
      public destroy(): void {
        destroy(this.editor);
      }
      public match = () => true;
    }
    editor.plugin.register([new LifeCyclePlugin()]);
    expect(setup).toBeCalledTimes(1);
    expect(setup).toBeCalledWith(editor);
    expect(destroy).toBeCalledTimes(0);
    editor.plugin.reset();
    expect(destroy).toBeCalledTimes(1);
    expect(destroy).toBeCalledWith(editor);
  });

  it("inherited plugin setup and destroy call super hooks", () => {
    const editor = new Editor();
    const order: string[] = [];
    class BasePlugin extends CorePlugin {
      public key = "base";
      public setup(): void {
        order.push(`base:setup:${this.editor === editor}`);
      }
      public destroy(): void {
        order.push("base:destroy");
      }
      public match = () => true;
    }
    class ChildPlugin extends BasePlugin {
      public prefix = "child";
      public setup(): void {
        super.setup();
        order.push(`child:setup:${this.prefix}`);
      }
      public destroy(): void {
        order.push("child:destroy");
        super.destroy();
      }
    }
    editor.plugin.register([new ChildPlugin()]);
    editor.plugin.reset();
    expect(order).toEqual([
      "base:setup:true",
      "child:setup:child",
      "child:destroy",
      "base:destroy",
    ]);
  });

  it("register reset destroys previous plugins before setup", () => {
    const editor = new Editor();
    const order: string[] = [];
    class FirstPlugin extends CorePlugin {
      public key = "first";
      public setup(): void {
        order.push("first:setup");
      }
      public destroy(): void {
        order.push("first:destroy");
      }
      public match = () => true;
    }
    class SecondPlugin extends CorePlugin {
      public key = "second";
      public setup(): void {
        order.push("second:setup");
      }
      public destroy(): void {
        order.push("second:destroy");
      }
      public match = () => true;
    }
    editor.plugin.register([new FirstPlugin()]);
    editor.plugin.register([new SecondPlugin()]);
    expect(order).toEqual(["first:setup", "first:destroy", "second:setup"]);
  });

  it("plugin event bind and unbind with @Bind", () => {
    const editor = new Editor();
    const listener = jest.fn(function (this: EventPlugin) {
      return this.count;
    });
    class EventPlugin extends CorePlugin {
      public key = "event";
      public count = 1;
      public setup(): void {
        this.editor.event.on(EDITOR_EVENT.PAINT, this.onPaint);
      }
      public destroy(): void {
        this.editor.event.off(EDITOR_EVENT.PAINT, this.onPaint);
      }
      @Bind
      public onPaint(...args: unknown[]): number {
        return listener.apply(this, args);
      }
      public match = () => true;
    }
    const plugin = new EventPlugin();
    editor.plugin.register([plugin]);
    editor.event.trigger(EDITOR_EVENT.PAINT, {});
    expect(listener).toBeCalledTimes(1);
    editor.plugin.reset();
    editor.event.trigger(EDITOR_EVENT.PAINT, {});
    expect(listener).toBeCalledTimes(1);
  });

  it("inherited @Bind method keeps subclass implementation and binding", () => {
    const editor = new Editor();
    const base = jest.fn();
    const child = jest.fn(function (this: ChildEventPlugin) {
      return this.prefix;
    });
    class BaseEventPlugin extends CorePlugin {
      public key = "base-event";
      public prefix = "base";
      public setup(): void {
        this.editor.event.on(EDITOR_EVENT.PAINT, this.onPaint);
      }
      public destroy(): void {
        this.editor.event.off(EDITOR_EVENT.PAINT, this.onPaint);
      }
      @Bind
      public onPaint(...args: unknown[]): string {
        base.apply(this, args);
        return this.prefix;
      }
      public match = () => true;
    }
    class ChildEventPlugin extends BaseEventPlugin {
      public prefix = "child";
      @Bind
      public onPaint(...args: unknown[]): string {
        return child.apply(this, args) as string;
      }
    }
    const plugin = new ChildEventPlugin();
    editor.plugin.register([plugin]);
    editor.event.trigger(EDITOR_EVENT.PAINT, {});
    expect(child).toBeCalledTimes(1);
    expect(base).not.toHaveBeenCalled();
    expect(plugin.onPaint).toBe(plugin.onPaint);
    editor.plugin.reset();
    editor.event.trigger(EDITOR_EVENT.PAINT, {});
    expect(child).toBeCalledTimes(1);
  });

  it("plugin call binds this and preserves context", () => {
    const editor = new Editor();
    const called = jest.fn();
    const payload: CopyContext = {
      delta: editor.state.block.toDelta(),
      html: document.createElement("div"),
    };
    class CallPlugin extends CorePlugin {
      public key = "call";
      public setup(): void {}
      public destroy(): void {}
      @Bind
      public willSetToClipboard(context: CopyContext): CopyContext {
        called(this, context);
        return context;
      }
      public match = () => true;
    }
    const plugin = new CallPlugin();
    editor.plugin.register([plugin]);
    const result = editor.plugin.call(CALLER_TYPE.WILL_SET_CLIPBOARD, payload);
    expect(called).toBeCalledTimes(1);
    expect(called).toBeCalledWith(plugin, payload);
    expect(result).toBe(payload);
  });
});
