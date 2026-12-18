import { CorePlugin, Editor } from "../../src/index";

describe("plugin inject", () => {
  class Plugin extends CorePlugin {
    public key = "plugin";
    public destroy(): void {}
    public setup(): void {}
    public match = () => true;
  }

  it("multi editor instance", () => {
    const editor1 = new Editor();
    const editor2 = new Editor();
    editor1.plugin.register([new Plugin()]);
    editor2.plugin.register([new Plugin()]);
    const pluginEditor1 = editor1.plugin.current[0].editor;
    const pluginEditor2 = editor2.plugin.current[0].editor;
    expect(pluginEditor1).toBe(editor1);
    expect(pluginEditor2).toBe(editor2);
    expect(pluginEditor1).not.toBe(pluginEditor2);
  });

  it("plugin setup called after register", () => {
    const editor = new Editor();
    const setup = jest.fn();
    class Plugin2 extends CorePlugin {
      public key = "plugin2";
      public destroy(): void {}
      public setup(): void {
        setup(this.editor);
      }
      public match = () => true;
    }
    editor.plugin.register([new Plugin2()]);
    expect(setup).toBeCalledTimes(1);
    expect(setup).toBeCalledWith(editor);
  });

  it("reject plugin registered to another editor", () => {
    const editor1 = new Editor();
    const editor2 = new Editor();
    const plugin = new Plugin();
    editor1.plugin.register([plugin]);
    expect(() => editor2.plugin.register([plugin])).toThrowError(
      "Editor Instance Mismatch: plugin"
    );
  });
});
