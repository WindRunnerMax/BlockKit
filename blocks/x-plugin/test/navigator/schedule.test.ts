import { BlockEditor } from "@block-kit/x-core";
import { CorePlugin } from "@block-kit/x-core";

import type { NavigatorPlugin } from "../../src/navigator/types";
import { EDITOR_NAV_PLUGIN_CACHE, getNavigatorPlugins } from "../../src/navigator/utils/schedule";

/**
 * 构造测试用编辑器
 */
const createEditor = () => {
  const editor = new BlockEditor({
    initial: {
      root: {
        id: "root",
        version: 1,
        data: { type: "ROOT", children: ["block1"], parent: "" },
      },
      block1: {
        id: "block1",
        version: 1,
        data: { type: "text", children: [], delta: [{ insert: "A" }], parent: "root" },
      },
    } as never,
  });
  return editor;
};

/**
 * 创建带 navigator 能力的测试插件
 * @param key 插件 key
 * @param order 执行顺序记录
 */
const createPlugin = (key: string, order: string[]) => {
  class TestPlugin extends CorePlugin {
    public key: string = key;
    public setup(): void {}
    public destroy(): void {}
    public renderNavigator() {
      return {
        menu: () => {
          order.push(key);
          return null;
        },
      };
    }
  }
  return new TestPlugin();
};

describe("navigator schedule", () => {
  it("should collect plugins by priority", () => {
    const editor = createEditor();
    const order: string[] = [];
    const low: NavigatorPlugin = {
      __PRIORITY__renderNavigator: 200,
      renderNavigator: () => ({
        menu: () => {
          order.push("low");
          return null;
        },
      }),
    };
    const high: NavigatorPlugin = {
      __PRIORITY__renderNavigator: 50,
      renderNavigator: () => ({
        menu: () => {
          order.push("high");
          return null;
        },
      }),
    };
    const cache = getNavigatorPlugins(editor, [low, high]);
    cache.menus.forEach(menu => menu({} as never));
    expect(order).toEqual(["high", "low"]);
  });

  it("should group icons / simples / menus", () => {
    const editor = createEditor();
    const plugin: NavigatorPlugin = {
      renderNavigator: () => ({
        icon: () => ({ el: null }),
        simple: () => null,
        menu: () => null,
      }),
    };
    const cache = getNavigatorPlugins(editor, [plugin]);
    expect(cache.icons).toHaveLength(1);
    expect(cache.simples).toHaveLength(1);
    expect(cache.menus).toHaveLength(1);
  });

  it("should reuse cache when plugin count unchanged", () => {
    const editor = createEditor();
    const plugin: NavigatorPlugin = { renderNavigator: () => ({}) };
    const first = getNavigatorPlugins(editor, [plugin]);
    const second = getNavigatorPlugins(editor, [plugin]);
    expect(second).toBe(first);
  });

  it("should rebuild cache when plugin count changes", () => {
    const editor = createEditor();
    const order: string[] = [];
    const plugin = createPlugin("test", order);
    editor.plugin.register([plugin]);
    const first = getNavigatorPlugins(editor, []);
    expect(first.count).toBe(1);
    // 注册新插件后数量变化, 缓存需要重建
    editor.plugin.register([plugin, createPlugin("test2", order)]);
    const second = getNavigatorPlugins(editor, []);
    expect(second).not.toBe(first);
    expect(second.count).toBe(2);
  });

  it("should store cache in weak map", () => {
    const editor = createEditor();
    getNavigatorPlugins(editor, []);
    expect(EDITOR_NAV_PLUGIN_CACHE.has(editor)).toBe(true);
  });

  it("should filter plugins without renderNavigator", () => {
    const editor = createEditor();
    class EmptyPlugin extends CorePlugin {
      public key: string = "empty";
      public setup(): void {}
      public destroy(): void {}
    }
    editor.plugin.register([new EmptyPlugin()]);
    const cache = getNavigatorPlugins(editor, []);
    expect(cache.icons).toHaveLength(0);
    expect(cache.simples).toHaveLength(0);
    expect(cache.menus).toHaveLength(0);
  });
});
