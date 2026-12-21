import path from 'node:path';
import type { McpChannels, McpState } from '@ipc';
import type { McpSettings } from './settings';

export type ProxyLaunch = { command: string; proxy: string; socket: string };

export const SERVER_NAME = 'home-capital';

export function claudeDesktopConfig({ command, proxy, socket }: ProxyLaunch): string {
  const server = { command, args: [proxy, '--socket', socket], env: { ELECTRON_RUN_AS_NODE: '1' } };
  return JSON.stringify({ mcpServers: { [SERVER_NAME]: server } }, null, 2);
}

export function claudeDesktopConfigFile(platform: string, home: string, appData: string): string {
  if (platform === 'darwin')
    return path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  if (platform === 'win32') return path.win32.join(appData, 'Claude', 'claude_desktop_config.json');
  return path.join(home, '.config', 'Claude', 'claude_desktop_config.json');
}

export function mcpChannels(settings: McpSettings, launch: ProxyLaunch, configFile: string): McpChannels {
  const state = (): McpState => ({
    access: settings.state(),
    config: claudeDesktopConfig(launch),
    config_file: configFile,
  });
  return {
    state,
    update: (patch) => {
      const updated = settings.update(patch);
      return updated.ok ? { ok: true, data: state() } : updated;
    },
  };
}
