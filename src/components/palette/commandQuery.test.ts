import { describe, expect, it, vi } from "vitest";
import type { CommandItem } from "../../commands";
import {
  FOLDER_COPY_ROUTE_COMMAND_ID,
  matchesCommandQuery,
  parseCommandQuery,
} from "./commandQuery";

function makeCmd(overrides: Partial<CommandItem>): CommandItem {
  return {
    id: "test.cmd",
    title: "测试命令",
    category: "操作",
    type: "action",
    source: "builtin",
    run: vi.fn(),
    ...overrides,
  };
}

describe("parseCommandQuery", () => {
  it("空输入返回空关键词和 null 路径", () => {
    expect(parseCommandQuery("   ")).toEqual({
      folderPath: null,
      keywordQuery: "",
    });
  });

  it("识别纯 Windows 盘符路径（含正反斜杠与空格）", () => {
    expect(parseCommandQuery(String.raw`E:\DevProjects\My App`)).toEqual({
      folderPath: String.raw`E:\DevProjects\My App`,
      keywordQuery: "",
    });
    expect(parseCommandQuery("D:/Projects/demo")).toEqual({
      folderPath: "D:/Projects/demo",
      keywordQuery: "",
    });
    expect(parseCommandQuery('C:\\')).toEqual({
      folderPath: 'C:\\',
      keywordQuery: "",
    });
  });

  it("自动剥离纯路径首尾成对引号", () => {
    expect(parseCommandQuery(String.raw`"C:\Users\40294\Desktop"`)).toEqual({
      folderPath: String.raw`C:\Users\40294\Desktop`,
      keywordQuery: "",
    });
    expect(parseCommandQuery(String.raw`'D:\Work Space\repo'`)).toEqual({
      folderPath: String.raw`D:\Work Space\repo`,
      keywordQuery: "",
    });
    expect(
      parseCommandQuery(String.raw`"D:\chromeDownload\AI Studio - 排查 Antigravity IDE 异常进程"`)
    ).toEqual({
      folderPath: String.raw`D:\chromeDownload\AI Studio - 排查 Antigravity IDE 异常进程`,
      keywordQuery: "",
    });
    expect(
      parseCommandQuery(String.raw`"D:\chromeDownload\ChatGPT - 修改Qoder默认终端\manifest.json"`)
    ).toEqual({
      folderPath: String.raw`D:\chromeDownload\ChatGPT - 修改Qoder默认终端\manifest.json`,
      keywordQuery: "",
    });
  });

  it("识别 UNC 网络路径", () => {
    expect(parseCommandQuery(String.raw`\\nas\shared\docs`)).toEqual({
      folderPath: String.raw`\\nas\shared\docs`,
      keywordQuery: "",
    });
  });

  it("识别 file:/// URI、用户目录与环境变量路径、多级 Unix 路径", () => {
    expect(parseCommandQuery("file:///E:/DevProjects/My%20App")).toEqual({
      folderPath: "E:/DevProjects/My App",
      keywordQuery: "",
    });
    expect(parseCommandQuery(String.raw`~\Desktop\projects`)).toEqual({
      folderPath: String.raw`~\Desktop\projects`,
      keywordQuery: "",
    });
    expect(parseCommandQuery(String.raw`%USERPROFILE%\Desktop`)).toEqual({
      folderPath: String.raw`%USERPROFILE%\Desktop`,
      keywordQuery: "",
    });
    expect(parseCommandQuery("/mnt/e/DevProjects/KeyboardCommand")).toEqual({
      folderPath: "/mnt/e/DevProjects/KeyboardCommand",
      keywordQuery: "",
    });
    // 单斜杠命令不应误判为路径
    expect(parseCommandQuery("/help")).toEqual({
      folderPath: null,
      keywordQuery: "/help",
    });
  });

  it("识别关键词 + 带引号路径", () => {
    expect(parseCommandQuery(String.raw`fc "D:\My Folder\src"`)).toEqual({
      folderPath: String.raw`D:\My Folder\src`,
      keywordQuery: "fc",
    });
    expect(parseCommandQuery(String.raw`"D:\My Folder\src" folder-copy`)).toEqual({
      folderPath: String.raw`D:\My Folder\src`,
      keywordQuery: "folder-copy",
    });
  });

  it("识别关键词 + 未加引号路径", () => {
    expect(parseCommandQuery(String.raw`打开文件夹内容复制 E:\DevProjects\KeyboardCommand`)).toEqual({
      folderPath: String.raw`E:\DevProjects\KeyboardCommand`,
      keywordQuery: "打开文件夹内容复制",
    });
  });

  it("普通关键词或含非法字符的字符串不误判为路径", () => {
    expect(parseCommandQuery("folder-copy")).toEqual({
      folderPath: null,
      keywordQuery: "folder-copy",
    });
    expect(parseCommandQuery(String.raw`C:\bad|path`)).toEqual({
      folderPath: null,
      keywordQuery: String.raw`C:\bad|path`,
    });
  });
});

describe("matchesCommandQuery", () => {
  const folderCopyRoute = makeCmd({
    id: FOLDER_COPY_ROUTE_COMMAND_ID,
    title: "打开文件夹内容复制",
    category: "页面",
    type: "jump",
    aliases: ["folder-copy", "fc"],
  });
  const promptsRoute = makeCmd({
    id: "route./prompts",
    title: "打开提示词片段",
    category: "页面",
    type: "jump",
    aliases: ["prompts"],
  });

  it("纯路径输入时仅保留打开文件夹内容复制命令", () => {
    const query = String.raw`E:\DevProjects\KeyboardCommand`;
    expect(matchesCommandQuery(folderCopyRoute, query)).toBe(true);
    expect(matchesCommandQuery(promptsRoute, query)).toBe(false);
  });

  it("关键词 + 路径组合输入时按关键词匹配命令", () => {
    const query = String.raw`fc D:\Projects\app`;
    expect(matchesCommandQuery(folderCopyRoute, query)).toBe(true);
    expect(matchesCommandQuery(promptsRoute, query)).toBe(false);
  });

  it("普通关键词按标题与别名正常匹配", () => {
    expect(matchesCommandQuery(promptsRoute, "prompts")).toBe(true);
    expect(matchesCommandQuery(folderCopyRoute, "prompts")).toBe(false);
  });
});
