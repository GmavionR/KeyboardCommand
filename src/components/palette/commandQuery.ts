import type { CommandItem } from "../../commands";

export const FOLDER_COPY_ROUTE_COMMAND_ID = "route./folder-copy";

export interface ParsedCommandQuery {
  /** 从输入中提取出的文件夹路径（已去除首尾空白与成对引号），未检测到则为 null */
  folderPath: string | null;
  /** 去除文件夹路径后剩余的命令关键词 */
  keywordQuery: string;
}

const INVALID_WIN_PATH_CHARS = /[<>"|?*]/;

function stripMatchingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizePathCandidate(raw: string): string {
  const unquoted = stripMatchingQuotes(raw);
  // 支持 file:///E:/... 或 file://localhost/E:/...
  if (/^file:\/\/\//i.test(unquoted)) {
    const stripped = unquoted.replace(/^file:\/\/\/+/i, "");
    try {
      return decodeURIComponent(stripped);
    } catch {
      return stripped;
    }
  }
  return unquoted;
}

function isValidFolderPathCandidate(candidate: string): boolean {
  if (!candidate) return false;

  // Windows 盘符路径: C:\foo, D:/bar, E:
  const isDrivePath = /^[a-zA-Z]:([\\/].*)?$/.test(candidate);
  // UNC 网络路径: \\server\share 或 \\server\share\dir
  const isUncPath = /^\\\\[^\\/\s]+[\\/][^\\/]+([\\/].*)?$/.test(candidate);
  // 用户目录 / 环境变量路径: ~/Desktop, ~\Desktop, %USERPROFILE%\Desktop
  const isHomeOrEnvPath =
    /^~[\\/].*/.test(candidate) || /^%[A-Za-z0-9_]+%([\\/].*)?$/.test(candidate);
  // 多级 Unix / WSL / Git Bash 路径: /mnt/d/foo（避免把单斜杠如 /help 误判为路径）
  const isMultiSegmentUnixPath = /^\/[^/\s]+\/[^/\s]*/.test(candidate);

  if (!isDrivePath && !isUncPath && !isHomeOrEnvPath && !isMultiSegmentUnixPath) {
    return false;
  }
  if (INVALID_WIN_PATH_CHARS.test(candidate)) return false;

  // 除盘符后的第 1 个冒号外，其余位置不应再出现冒号
  const colonCheckTarget = isDrivePath ? candidate.slice(2) : candidate;
  if (colonCheckTarget.includes(":")) return false;

  return true;
}

/**
 * 解析命令面板输入：支持纯路径、带引号路径，以及「命令关键词 + 路径」组合输入。
 */
export function parseCommandQuery(query: string): ParsedCommandQuery {
  const trimmed = query.trim();
  if (!trimmed) {
    return { folderPath: null, keywordQuery: "" };
  }

  // 1. 整体就是合法路径（含首尾成对引号或 file:/// URI）
  const wholeCandidate = normalizePathCandidate(trimmed);
  if (isValidFolderPathCandidate(wholeCandidate)) {
    return { folderPath: wholeCandidate, keywordQuery: "" };
  }

  // 2. 包含带引号的路径片段，例如: fc "C:\Program Files\Demo"
  const quotedMatch = trimmed.match(
    /["']((?:file:\/\/\/|[a-zA-Z]:[\\/]?|\\\\[^\\/\s]+[\\/]|~[\\/]|%[A-Za-z0-9_]+%[\\/]?|\/[^/\s]+\/)[^"']*)["']/i
  );
  if (quotedMatch) {
    const candidate = normalizePathCandidate(quotedMatch[1]);
    if (isValidFolderPathCandidate(candidate)) {
      const keywordQuery = (
        trimmed.slice(0, quotedMatch.index) +
        " " +
        trimmed.slice((quotedMatch.index ?? 0) + quotedMatch[0].length)
      )
        .replace(/\s+/g, " ")
        .trim();
      return { folderPath: candidate, keywordQuery };
    }
  }

  // 3. 「关键词 + 空格 + 未加引号路径」形式，例如: 打开文件夹内容复制 D:\Dev\My App
  const trailingPathMatch = trimmed.match(
    /\s+((?:file:\/\/\/|[a-zA-Z]:(?:[\\/].*)?|\\\\[^\\/\s]+[\\/].*|~[\\/].*|%[A-Za-z0-9_]+%(?:[\\/].*)?|\/[^/\s]+\/.*))$/i
  );
  if (trailingPathMatch && trailingPathMatch.index !== undefined) {
    const candidate = normalizePathCandidate(trailingPathMatch[1]);
    if (isValidFolderPathCandidate(candidate)) {
      const keywordQuery = trimmed.slice(0, trailingPathMatch.index).trim();
      return { folderPath: candidate, keywordQuery };
    }
  }

  return { folderPath: null, keywordQuery: trimmed };
}

/**
 * 判断命令项是否匹配命令面板输入。
 * 当输入为纯文件夹路径时，保留「打开文件夹内容复制」命令以便直接回车加载。
 */
export function matchesCommandQuery(item: CommandItem, query: string): boolean {
  const { folderPath, keywordQuery } = parseCommandQuery(query);

  if (!keywordQuery) {
    if (!folderPath) return true;
    return item.id === FOLDER_COPY_ROUTE_COMMAND_ID;
  }

  const q = keywordQuery.toLowerCase();
  if (item.title.toLowerCase().includes(q)) return true;
  return (item.aliases ?? []).some((a) => a.toLowerCase().includes(q));
}
