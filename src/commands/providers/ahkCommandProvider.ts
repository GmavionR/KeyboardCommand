/**
 * AhkCommandProvider — 从本地 AHK Named Pipe 服务拉取命令列表
 *
 * 通过 Tauri 命令 `list_ahk_commands` 与 AHK `IpcPipeServer` 通信。
 * 若 AHK 未启动或连接失败，静默降级为空列表，不影响内置命令面板使用。
 */

import { invoke } from '@tauri-apps/api/core';
import type { CommandItem, CommandProvider } from '../types';

export interface AhkCommandDto {
  name: string;
  hsTrigger?: string;
  desc?: string;
}

export function mapAhkCommandsToItems(dtos: AhkCommandDto[]): CommandItem[] {
  return dtos
    .filter((dto) => dto.name.trim().length > 0)
    .map((dto) => {
      const title = dto.desc?.trim()
        ? `${dto.name} — ${dto.desc.trim()}`
        : dto.name;
      const aliases = [dto.name, dto.desc, dto.hsTrigger]
        .map((v) => v?.trim() ?? '')
        .filter((v) => v.length > 0);

      return {
        id: `ahk.${dto.name}`,
        title,
        category: 'AHK',
        type: 'action',
        source: 'feature',
        aliases,
        shortcut: dto.hsTrigger?.trim() || undefined,
        icon: 'terminal',
        run: async () => {
          await invoke('exec_ahk_command', { name: dto.name });
        },
      };
    });
}

export const ahkCommandProvider: CommandProvider = {
  id: 'ahk.ipc',

  async getCommands(): Promise<CommandItem[]> {
    try {
      const dtos = await invoke<AhkCommandDto[]>('list_ahk_commands');
      return mapAhkCommandsToItems(dtos);
    } catch {
      return [];
    }
  },
};
