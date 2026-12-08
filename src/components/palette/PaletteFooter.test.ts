import { describe, it, expect } from "vitest";
import {
  getFooterLeftHints,
  getGlobalShortcutRows,
  shortcutKeys,
} from "./PaletteFooter";

describe("shortcutKeys", () => {
  it("将组合键拆分为按键标签并将 Super/Meta 转为 Win", () => {
    expect(shortcutKeys("Ctrl+Shift+K")).toEqual(["Ctrl", "Shift", "K"]);
    expect(shortcutKeys("Super + Alt + P")).toEqual(["Win", "Alt", "P"]);
    expect(shortcutKeys("Meta+Space")).toEqual(["Win", "Space"]);
  });
});

describe("getFooterLeftHints", () => {
  it("命令模式仅显示执行提示，提示词模式显示发送与打开文件夹，空白模式为空", () => {
    expect(getFooterLeftHints("command")).toEqual([
      { keys: ["↵"], label: "执行" },
    ]);
    expect(getFooterLeftHints("prompts")).toEqual([
      { keys: ["↵"], label: "发送" },
      { keys: ["Ctrl+O"], label: "打开文件夹" },
    ]);
    expect(getFooterLeftHints("blank")).toEqual([]);
  });
});

describe("getGlobalShortcutRows", () => {
  it("返回四组全局快捷键并动态绑定唤起热键", () => {
    expect(getGlobalShortcutRows("Ctrl+Shift+K")).toEqual([
      { keys: ["Tab"], label: "切换面板形态" },
      { keys: ["Ctrl+1..3"], label: "直达指定标签页" },
      { keys: ["Esc"], label: "隐藏命令面板" },
      { keys: ["Ctrl", "Shift", "K"], label: "全局唤起面板" },
    ]);

    expect(getGlobalShortcutRows("Alt+Space")[3]).toEqual({
      keys: ["Alt", "Space"],
      label: "全局唤起面板",
    });
  });
});
