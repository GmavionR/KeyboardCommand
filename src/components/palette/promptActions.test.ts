import { describe, it, expect } from "vitest";
import type { PromptItem } from "../../types/prompt";
import {
  findSelectedPrompt,
  isRevealPromptFolderShortcut,
  resolvePaletteEscapeAction,
} from "./promptActions";

const SAMPLE_PROMPTS: PromptItem[] = [
  {
    id: "使用中文回答",
    title: "使用中文回答",
    command: "ancn",
    content: "请保持中文回答",
    filePath: "C:\\prompts\\使用中文回答.md",
  },
  {
    id: "给出 demo 验证观点",
    title: "给出 demo 验证观点",
    command: "demo",
    content: "给出 demo",
    filePath: "C:\\prompts\\给出 demo 验证观点.md",
  },
];

describe("isRevealPromptFolderShortcut", () => {
  it("匹配单独的 Ctrl+O（忽略大小写并兼容 KeyO）", () => {
    expect(
      isRevealPromptFolderShortcut({
        key: "o",
        code: "KeyO",
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toBe(true);

    expect(
      isRevealPromptFolderShortcut({
        key: "O",
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toBe(true);
  });

  it("忽略未按 Ctrl 或叠加了其他修饰键的组合", () => {
    expect(
      isRevealPromptFolderShortcut({
        key: "o",
        code: "KeyO",
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toBe(false);

    expect(
      isRevealPromptFolderShortcut({
        key: "o",
        code: "KeyO",
        ctrlKey: true,
        altKey: false,
        shiftKey: true,
        metaKey: false,
      }),
    ).toBe(false);

    expect(
      isRevealPromptFolderShortcut({
        key: "o",
        code: "KeyO",
        ctrlKey: true,
        altKey: true,
        shiftKey: false,
        metaKey: false,
      }),
    ).toBe(false);
  });
});

describe("findSelectedPrompt", () => {
  it("根据 aria-selected=true 节点的 data-prompt-path 返回对应 PromptItem", () => {
    const fakeRoot = {
      querySelector: (selector: string) => {
        expect(selector).toBe('[cmdk-item][aria-selected="true"]');
        return {
          getAttribute: (name: string) =>
            name === "data-prompt-path"
              ? "C:\\prompts\\给出 demo 验证观点.md"
              : null,
        } as unknown as Element;
      },
    };

    const result = findSelectedPrompt(fakeRoot, SAMPLE_PROMPTS);
    expect(result).toEqual(SAMPLE_PROMPTS[1]);
  });

  it("当没有选中项或列表为空时返回 undefined", () => {
    const emptyRoot = {
      querySelector: () => null,
    };

    expect(findSelectedPrompt(null, SAMPLE_PROMPTS)).toBeUndefined();
    expect(findSelectedPrompt(emptyRoot, SAMPLE_PROMPTS)).toBeUndefined();
    expect(findSelectedPrompt(emptyRoot, [])).toBeUndefined();
  });
});

describe("resolvePaletteEscapeAction", () => {
  it("输入法组字期间按下 Esc 放行给输入法处理", () => {
    expect(
      resolvePaletteEscapeAction({
        isComposing: true,
        shortcutsOpen: true,
        query: "测试",
      }),
    ).toBe("ignore");
  });

  it("快捷键浮层开启时优先关闭浮层", () => {
    expect(
      resolvePaletteEscapeAction({
        isComposing: false,
        shortcutsOpen: true,
        query: "测试",
      }),
    ).toBe("close-shortcuts");
  });

  it("输入框有文字（含空白字符）时清空输入框而不关闭面板", () => {
    expect(
      resolvePaletteEscapeAction({
        isComposing: false,
        shortcutsOpen: false,
        query: "abc",
      }),
    ).toBe("clear-query");

    expect(
      resolvePaletteEscapeAction({
        isComposing: false,
        shortcutsOpen: false,
        query: " ",
      }),
    ).toBe("clear-query");
  });

  it("输入框为空且浮层未开启时隐藏命令面板", () => {
    expect(
      resolvePaletteEscapeAction({
        isComposing: false,
        shortcutsOpen: false,
        query: "",
      }),
    ).toBe("hide");
  });
});
