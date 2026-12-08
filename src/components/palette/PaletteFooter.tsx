import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { CSSProperties } from "react";
import { Keyboard } from "lucide-react";

export type PaletteFooterMode = "command" | "prompts" | "blank";

export interface FooterHintItem {
  keys: string[];
  label: string;
}

export const KBD_CHIP =
  "inline-flex h-5 min-w-5 items-center justify-center rounded border border-pal-border bg-pal-raised px-1.5 font-mono text-[10px] font-medium text-pal-muted-fg shadow-[0_1px_0_var(--pal-border)] whitespace-nowrap select-none";

/** 将热键字符串拆分为按键数组，并将 Super/Meta 规范化为 Win */
export function shortcutKeys(shortcut: string): string[] {
  return shortcut
    .split("+")
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => (k === "Super" || k === "Meta" ? "Win" : k));
}

/** 根据当前面板模式返回底部左侧上下文操作提示 */
export function getFooterLeftHints(mode: PaletteFooterMode): FooterHintItem[] {
  if (mode === "command") {
    return [{ keys: ["↵"], label: "执行" }];
  }
  if (mode === "prompts") {
    return [
      { keys: ["↵"], label: "发送" },
      { keys: ["Ctrl+O"], label: "打开文件夹" },
    ];
  }
  return [];
}

/** 返回「全局快捷键」浮层展示的四组快捷键条目 */
export function getGlobalShortcutRows(shortcut: string): FooterHintItem[] {
  return [
    { keys: ["Tab"], label: "切换面板形态" },
    { keys: ["Ctrl+1..3"], label: "直达指定标签页" },
    { keys: ["Esc"], label: "隐藏命令面板" },
    { keys: shortcutKeys(shortcut), label: "全局唤起面板" },
  ];
}

interface PaletteFooterProps {
  mode: PaletteFooterMode;
  shortcut: string;
  shortcutsOpen: boolean;
  onShortcutsOpenChange: (open: boolean) => void;
}

const HOVER_CLOSE_DELAY_MS = 140;

/**
 * 命令面板底部信息条：左侧展示当前模式上下文按键提示，
 * 右侧提供列表导航指引与「快捷键」悬浮/点击提示浮层触发按钮。
 */
export function PaletteFooter({
  mode,
  shortcut,
  shortcutsOpen,
  onShortcutsOpenChange,
}: PaletteFooterProps) {
  const popoverId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const pinnedRef = useRef(false);
  const [fallbackStyle, setFallbackStyle] = useState<CSSProperties | undefined>(
    undefined,
  );

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openPopover = useCallback(() => {
    clearCloseTimer();
    onShortcutsOpenChange(true);
  }, [clearCloseTimer, onShortcutsOpenChange]);

  const closePopoverImmediately = useCallback(() => {
    clearCloseTimer();
    pinnedRef.current = false;
    onShortcutsOpenChange(false);
  }, [clearCloseTimer, onShortcutsOpenChange]);

  const scheduleClose = useCallback(() => {
    if (pinnedRef.current) return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (!pinnedRef.current) {
        onShortcutsOpenChange(false);
      }
    }, HOVER_CLOSE_DELAY_MS);
  }, [clearCloseTimer, onShortcutsOpenChange]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  // 同步原生 Popover API 显隐到 Top Layer，避免被容器 overflow-hidden 裁切
  useEffect(() => {
    const el = popoverRef.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      const isOpen = el.matches(":popover-open");
      if (shortcutsOpen && !isOpen) {
        el.showPopover();
      } else if (!shortcutsOpen && isOpen) {
        el.hidePopover();
      }
    } catch {
      // 忽略旧环境或节点卸载过程中的 Popover 状态异常
    }
  }, [shortcutsOpen]);

  // 外部重置关闭时同步清理固定标记
  useEffect(() => {
    if (!shortcutsOpen) {
      pinnedRef.current = false;
    }
  }, [shortcutsOpen]);

  // 若点击固定展开，点击浮层与触发按钮之外的区域时关闭
  useEffect(() => {
    if (!shortcutsOpen) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      closePopoverImmediately();
    }
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, [shortcutsOpen, closePopoverImmediately]);

  // 不支持 CSS Anchor Positioning 时（如早期 WebView2），回退为基于触发器矩形的 fixed 定位
  useLayoutEffect(() => {
    if (!shortcutsOpen) return;
    const supportsAnchor =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("bottom", "anchor(top)");
    if (supportsAnchor) {
      setFallbackStyle(undefined);
      return;
    }
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    setFallbackStyle({
      position: "fixed",
      inset: "auto",
      margin: 0,
      bottom: `${Math.round(window.innerHeight - rect.top + 8)}px`,
      right: `${Math.round(window.innerWidth - rect.right)}px`,
    });
  }, [shortcutsOpen, mode]);

  const handleBlur = useCallback(
    (e: React.FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (
        next &&
        (triggerRef.current?.contains(next) ||
          popoverRef.current?.contains(next))
      ) {
        return;
      }
      if (!pinnedRef.current) {
        scheduleClose();
      }
    },
    [scheduleClose],
  );

  const leftHints = getFooterLeftHints(mode);
  const globalRows = getGlobalShortcutRows(shortcut);

  return (
    <div className="flex items-center justify-between border-t border-pal-border bg-pal-muted/40 px-3.5 py-2 text-[11px] text-pal-muted-fg select-none">
      {/* 左侧：当前模式核心操作提示 */}
      <div className="flex items-center gap-3.5 whitespace-nowrap overflow-hidden">
        {leftHints.map((hint) => (
          <span
            key={hint.label}
            className="flex items-center gap-1.5 whitespace-nowrap"
          >
            {hint.keys.map((k) => (
              <kbd key={k} className={KBD_CHIP}>
                {k}
              </kbd>
            ))}
            <span>{hint.label}</span>
          </span>
        ))}
      </div>

      {/* 右侧：列表导航提示 + 「快捷键」悬浮触发器 */}
      <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0 pl-2">
        {mode !== "blank" && (
          <>
            <span
              className="h-3.5 w-px bg-pal-border"
              aria-hidden="true"
            />
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <kbd className={KBD_CHIP}>↑ ↓</kbd>
              <span>选择</span>
            </span>
          </>
        )}

        <button
          ref={triggerRef}
          type="button"
          aria-expanded={shortcutsOpen}
          aria-controls={popoverId}
          onMouseEnter={openPopover}
          onMouseLeave={scheduleClose}
          onFocus={openPopover}
          onBlur={handleBlur}
          onClick={() => {
            if (shortcutsOpen && pinnedRef.current) {
              closePopoverImmediately();
            } else {
              pinnedRef.current = true;
              openPopover();
            }
          }}
          className={`palette-shortcuts-trigger inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-pal-brand/40 ${
            shortcutsOpen
              ? "border-pal-brand/40 bg-pal-raised text-pal-fg shadow-[0_1px_2px_var(--pal-border)]"
              : "border-pal-border bg-pal-raised text-pal-fg shadow-[0_1px_0_var(--pal-border)] hover:border-pal-muted-fg/40 hover:bg-pal-surface"
          }`}
        >
          <Keyboard
            className="size-3.5 text-pal-muted-fg"
            aria-hidden="true"
          />
          <span>快捷键</span>
        </button>

        {/* 全局快捷键提示浮层（紧密跟随按钮 DOM 顺序以符合无障碍阅读顺序） */}
        <div
          ref={popoverRef}
          id={popoverId}
          role="tooltip"
          popover="manual"
          style={fallbackStyle}
          onMouseEnter={openPopover}
          onMouseLeave={scheduleClose}
          onBlur={handleBlur}
          className="palette-shortcuts-popover w-[264px] rounded-xl border border-pal-border bg-pal-raised p-3.5 text-pal-fg shadow-[0_14px_34px_-8px_oklch(0.25_0.04_240_/_0.22),0_2px_8px_-2px_oklch(0.25_0.04_240_/_0.08)] dark:shadow-[0_18px_40px_-8px_oklch(0_0_0_/_0.6),0_0_0_1px_oklch(1_0_0_/_0.08)] select-none"
        >
          <div className="flex items-center justify-between border-b border-pal-border pb-2.5">
            <span className="text-xs font-semibold text-pal-fg">
              全局快捷键
            </span>
            <span className="text-[11px] text-pal-muted-fg">任意面板可用</span>
          </div>

          <div className="mt-2.5 flex flex-col gap-2">
            {globalRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-pal-muted-fg">{row.label}</span>
                <span className="flex items-center gap-1 shrink-0">
                  {row.keys.map((k) => (
                    <kbd key={k} className={KBD_CHIP}>
                      {k}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
