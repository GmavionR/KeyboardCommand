import { listen } from "@tauri-apps/api/event";
import { router } from "../router";
import { OPEN_FOLDER_EVENT } from "./providers/folderCopyProvider";
import { LOAD_FOLDER_EVENT } from "./providers/builtinRouteProvider";
import {
  OPEN_SYSTEM_SETTINGS_EVENT,
  OPEN_PAGE_SETTINGS_EVENT,
} from "./providers/settingsProvider";

/** 命令面板派发的路由跳转事件 */
export const NAVIGATE_EVENT = "kbc://navigate";

export {
  OPEN_FOLDER_EVENT,
  LOAD_FOLDER_EVENT,
  OPEN_SYSTEM_SETTINGS_EVENT,
  OPEN_PAGE_SETTINGS_EVENT,
};

// ─────────────────────────────────────────────
// 文件夹选择器跨页调度状态
// ─────────────────────────────────────────────
let openFolderHandler: (() => Promise<void> | void) | null = null;
let pendingOpenFolder = false;

export function registerOpenFolderHandler(handler: () => Promise<void> | void) {
  openFolderHandler = handler;
  if (pendingOpenFolder) {
    pendingOpenFolder = false;
    setTimeout(() => {
      void handler();
    }, 120);
  }
  return () => {
    if (openFolderHandler === handler) {
      openFolderHandler = null;
    }
  };
}

export async function dispatchOpenFolder() {
  const currentPath = router.state.location.pathname;
  if (currentPath !== "/folder-copy") {
    pendingOpenFolder = true;
    await router.navigate({ to: "/folder-copy" });
  } else {
    if (openFolderHandler) {
      void openFolderHandler();
    } else {
      pendingOpenFolder = true;
    }
  }
}

// ─────────────────────────────────────────────
// 指定文件夹路径填充并加载跨页调度状态
// ─────────────────────────────────────────────
let loadFolderHandler: ((folderPath: string) => Promise<void> | void) | null = null;
let pendingLoadFolderPath: string | null = null;

export function hasPendingLoadFolder() {
  return pendingLoadFolderPath !== null;
}

export function registerLoadFolderHandler(
  handler: (folderPath: string) => Promise<void> | void
) {
  loadFolderHandler = handler;
  if (pendingLoadFolderPath !== null) {
    const targetPath = pendingLoadFolderPath;
    pendingLoadFolderPath = null;
    setTimeout(() => {
      void handler(targetPath);
    }, 120);
  }
  return () => {
    if (loadFolderHandler === handler) {
      loadFolderHandler = null;
    }
  };
}

export async function dispatchLoadFolder(folderPath: string) {
  const normalized = folderPath.trim();
  if (!normalized) return;

  const currentPath = router.state.location.pathname;
  if (currentPath !== "/folder-copy") {
    pendingLoadFolderPath = normalized;
    await router.navigate({ to: "/folder-copy" });
  } else {
    if (loadFolderHandler) {
      void loadFolderHandler(normalized);
    } else {
      pendingLoadFolderPath = normalized;
    }
  }
}

// ─────────────────────────────────────────────
// 页面功能设置跨页调度状态
// ─────────────────────────────────────────────
let openPageSettingsHandler: (() => void) | null = null;
let pendingPageSettings = false;

export function registerOpenPageSettingsHandler(handler: () => void) {
  openPageSettingsHandler = handler;
  if (pendingPageSettings) {
    pendingPageSettings = false;
    setTimeout(() => {
      handler();
    }, 120);
  }
  return () => {
    if (openPageSettingsHandler === handler) {
      openPageSettingsHandler = null;
    }
  };
}

export async function dispatchOpenPageSettings() {
  const currentPath = router.state.location.pathname;
  if (currentPath !== "/folder-copy") {
    pendingPageSettings = true;
    await router.navigate({ to: "/folder-copy" });
  } else {
    if (openPageSettingsHandler) {
      openPageSettingsHandler();
    } else {
      pendingPageSettings = true;
    }
  }
}

// ─────────────────────────────────────────────
// 全局系统设置状态管理（供 RootLayout 与 TitleBar 共享）
// ─────────────────────────────────────────────
let isSystemSettingsOpen = false;
const systemSettingsListeners = new Set<(open: boolean) => void>();

export function getSystemSettingsOpen() {
  return isSystemSettingsOpen;
}

export function subscribeSystemSettings(listener: (open: boolean) => void) {
  systemSettingsListeners.add(listener);
  return () => systemSettingsListeners.delete(listener);
}

export function openSystemSettings() {
  isSystemSettingsOpen = true;
  for (const listener of systemSettingsListeners) {
    listener(true);
  }
}

export function closeSystemSettings() {
  isSystemSettingsOpen = false;
  for (const listener of systemSettingsListeners) {
    listener(false);
  }
}

// ─────────────────────────────────────────────
// 主窗口统一事件调度入口
// ─────────────────────────────────────────────
export async function initMainWindowDispatcher() {
  const unlisteners: Array<() => void> = [];

  // 若窗口由销毁后重新创建，检查是否存在未决的调度动作
  try {
    const pendingAction = localStorage.getItem("kbc_pending_action");
    const pendingPayloadRaw = localStorage.getItem("kbc_pending_action_payload");
    if (pendingAction) {
      localStorage.removeItem("kbc_pending_action");
      localStorage.removeItem("kbc_pending_action_payload");
      if (pendingAction === OPEN_FOLDER_EVENT) {
        void dispatchOpenFolder();
      } else if (pendingAction === LOAD_FOLDER_EVENT && pendingPayloadRaw) {
        try {
          const parsed = JSON.parse(pendingPayloadRaw) as unknown;
          if (typeof parsed === "string" && parsed.trim()) {
            void dispatchLoadFolder(parsed);
          }
        } catch (_) {}
      } else if (pendingAction === OPEN_PAGE_SETTINGS_EVENT) {
        void dispatchOpenPageSettings();
      } else if (pendingAction === OPEN_SYSTEM_SETTINGS_EVENT) {
        openSystemSettings();
      }
    }
  } catch (_) {}

  unlisteners.push(
    await listen<string>(NAVIGATE_EVENT, ({ payload }) => {
      if (payload === "/folder-copy" || payload === "/prompts") {
        void router.navigate({ to: payload as "/folder-copy" | "/prompts" });
      }
    })
  );

  unlisteners.push(
    await listen(OPEN_FOLDER_EVENT, () => {
      try {
        localStorage.removeItem("kbc_pending_action");
        localStorage.removeItem("kbc_pending_action_payload");
      } catch (_) {}
      void dispatchOpenFolder();
    })
  );

  unlisteners.push(
    await listen<string>(LOAD_FOLDER_EVENT, ({ payload }) => {
      try {
        localStorage.removeItem("kbc_pending_action");
        localStorage.removeItem("kbc_pending_action_payload");
      } catch (_) {}
      if (typeof payload === "string" && payload.trim()) {
        void dispatchLoadFolder(payload);
      }
    })
  );

  unlisteners.push(
    await listen(OPEN_PAGE_SETTINGS_EVENT, () => {
      try { localStorage.removeItem("kbc_pending_action"); } catch (_) {}
      void dispatchOpenPageSettings();
    })
  );

  unlisteners.push(
    await listen(OPEN_SYSTEM_SETTINGS_EVENT, () => {
      try { localStorage.removeItem("kbc_pending_action"); } catch (_) {}
      openSystemSettings();
    })
  );

  return () => {
    unlisteners.forEach((fn) => fn());
  };
}
