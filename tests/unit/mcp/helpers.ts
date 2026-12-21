import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from 'vitest';
import { memoryDb } from '@db';
import { createServices } from '@services';
import type { Services } from '@services';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { McpSettings } from '../../../electron/mcp/settings';
import type { McpAccess } from '../../../electron/mcp/settings';
import { McpTools } from '../../../electron/mcp/tools';
import type { ToolAnswer } from '../../../electron/mcp/catalog';
import { SettingsFile } from '../../../electron/settings-file';

export function setupTools(access: Partial<McpAccess> = {}, demo = false) {
  const db = memoryDb();
  const client = new FakeRatesClient();
  const services: Services = createServices(db, client, () => NOW);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-tools-')), 'settings.json');
  const settings = new McpSettings(new SettingsFile(file, 'mcp'));
  settings.update(access);
  const written: number[] = [];
  const tools = new McpTools({
    services: () => services,
    db: () => db,
    settings,
    demoOpen: () => demo,
    version: '1.2.0',
    now: () => NOW,
    onWritten: () => written.push(1),
  });
  return { db, client, services, settings, tools, written };
}

export async function dataOf(answer: Promise<ToolAnswer>): Promise<unknown> {
  const done = await answer;
  if (!done.ok) throw new Error(done.message);
  return done.data;
}

export async function messageOf(answer: Promise<ToolAnswer>): Promise<string> {
  const done = await answer;
  expect(done.ok).toBe(false);
  return done.ok ? '' : done.message;
}

export const ignoreFileRule = (name: string) => ({
  name,
  enabled: true,
  conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
  results: [{ action: 'ignore' }],
  level: 'sure',
  auto_approve: false,
  priority: 0,
});
