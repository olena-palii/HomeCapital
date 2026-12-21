import type { McpAccess } from '@ipc';
import type { Result } from '@services';
import type { SettingsFile } from '../settings-file';

export type { McpAccess };

export type McpArea = keyof McpAccess;

export const AREA_TITLES: Record<McpArea, string> = {
  rules: 'Classification Rules',
  formats: 'Statement Formats',
  tables: 'Other Data Tables',
  reports: 'Reports',
};

const DEFAULTS: McpAccess = { rules: 'write', formats: 'write', tables: 'read', reports: 'read' };

const CHOICES: Record<McpArea, readonly string[]> = {
  rules: ['off', 'read', 'write'],
  formats: ['off', 'read', 'write'],
  tables: ['off', 'read'],
  reports: ['off', 'read'],
};

const CHOICE_TEXT: Record<McpArea, string> = {
  rules: 'off, read, or write',
  formats: 'off, read, or write',
  tables: 'off or read',
  reports: 'off or read',
};

const RANK = { off: 0, read: 1, write: 2 } as const;

const areas = Object.keys(DEFAULTS) as McpArea[];

export class McpSettings {
  constructor(private readonly file: SettingsFile) {}

  state(): McpAccess {
    return { ...DEFAULTS, ...this.chosen() };
  }

  update(patch: Partial<McpAccess>): Result<McpAccess> {
    for (const area of areas) {
      const value = patch[area];
      if (value !== undefined && !CHOICES[area].includes(value))
        return { ok: false, issues: [{ field: area, message: `${AREA_TITLES[area]} can be ${CHOICE_TEXT[area]}` }] };
    }
    const chosen = { ...this.chosen(), ...patch };
    this.file.write(chosen);
    return { ok: true, data: { ...DEFAULTS, ...chosen } };
  }

  private chosen(): Partial<McpAccess> {
    const stored = this.file.read();
    const section = typeof stored === 'object' && stored !== null ? (stored as Record<string, unknown>) : {};
    return Object.fromEntries(
      areas.flatMap((area) => {
        const value = section[area];
        return typeof value === 'string' && CHOICES[area].includes(value) ? [[area, value]] : [];
      }),
    );
  }

  allows(area: McpArea, level: 'read' | 'write'): boolean {
    return RANK[this.state()[area]] >= RANK[level];
  }
}
