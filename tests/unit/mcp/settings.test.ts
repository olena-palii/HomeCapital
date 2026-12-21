import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { McpSettings } from '../../../electron/mcp/settings';
import { SettingsFile } from '../../../electron/settings-file';

function setup(content?: string) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-settings-')), 'settings.json');
  if (content !== undefined) fs.writeFileSync(file, content);
  return { file, settings: new McpSettings(new SettingsFile(file, 'mcp')) };
}

describe('McpSettings', () => {
  it('defaults to Read for rules, formats, other data tables, and reports', () => {
    expect(setup().settings.state()).toEqual({ rules: 'read', formats: 'read', tables: 'read', reports: 'read' });
  });

  it('keeps a change in the section mcp of the settings file', () => {
    const { file, settings } = setup(JSON.stringify({ backups: { enabled: true } }));

    settings.update({ rules: 'write', tables: 'off' });

    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
      backups: { enabled: true },
      mcp: { rules: 'write', formats: 'read', tables: 'off', reports: 'read' },
    });
    expect(new McpSettings(new SettingsFile(file, 'mcp')).state().rules).toBe('write');
  });

  it('Write includes Read and Off turns both off', () => {
    const { settings } = setup();
    settings.update({ formats: 'write' });

    expect(settings.allows('formats', 'read')).toBe(true);
    expect(settings.allows('formats', 'write')).toBe(true);
    settings.update({ formats: 'off' });
    expect(settings.allows('formats', 'read')).toBe(false);
    expect(settings.allows('formats', 'write')).toBe(false);
  });

  it('Read does not allow Write', () => {
    expect(setup().settings.allows('rules', 'write')).toBe(false);
  });

  it('a broken section or broken values give the defaults for what is broken', () => {
    expect(setup(JSON.stringify({ mcp: 'yes' })).settings.state()).toEqual({
      rules: 'read',
      formats: 'read',
      tables: 'read',
      reports: 'read',
    });
    expect(setup(JSON.stringify({ mcp: { rules: 'write', tables: 'write', reports: 1 } })).settings.state()).toEqual({
      rules: 'write',
      formats: 'read',
      tables: 'read',
      reports: 'read',
    });
  });

  it('refuses a value a row does not have', () => {
    const { settings } = setup();

    expect(settings.update({ tables: 'write' as 'read' })).toEqual({
      ok: false,
      issues: [{ field: 'tables', message: 'Other Data Tables can be off or read' }],
    });
    expect(settings.state().tables).toBe('read');
  });
});
