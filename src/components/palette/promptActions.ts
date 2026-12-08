import type { PromptItem } from "../../types/prompt";

export interface ShortcutKeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

/** 判断按键是否为提示词列表中“打开所在文件夹”的快捷键 (Ctrl+O) */
export function isRevealPromptFolderShortcut(e: ShortcutKeyEventLike): boolean {
  return (
    e.ctrlKey &&
    !e.altKey &&
    !e.shiftKey &&
    !e.metaKey &&
    (e.key.toLowerCase() === "o" || e.code === "KeyO")
  );
}

/** 从 cmdk 容器中查找当前高亮选中的提示词条目 */
export function findSelectedPrompt(
  rootEl: Pick<ParentNode, "querySelector"> | null,
  items: readonly PromptItem[],
): PromptItem | undefined {
  const selectedEl = rootEl?.querySelector('[cmdk-item][aria-selected="true"]');
  const selectedPath = selectedEl?.getAttribute("data-prompt-path");
  if (!selectedPath) return undefined;
  return items.find((item) => item.filePath === selectedPath);
}

export type PaletteEscapeAction =
  | "ignore"
  | "close-shortcuts"
  | "clear-query"
  | "hide";

export interface PaletteEscapeState {
  isComposing: boolean;
  shortcutsOpen: boolean;
  query: string;
}

/** 决定命令面板按下 Esc 时的优先级动作：组字放行 > 关闭快捷键浮层 > 清空搜索词 > 隐藏面板 */
export function resolvePaletteEscapeAction({
  isComposing,
  shortcutsOpen,
  query,
}: PaletteEscapeState): PaletteEscapeAction {
  if (isComposing) return "ignore";
  if (shortcutsOpen) return "close-shortcuts";
  if (query.length > 0) return "clear-query";
  return "hide";
}
