import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { SettingsDialog } from '../../../src/components/settings';
import { bankProps } from './bank-props';
import type { ClaudeAccess, ClaudeMcpProps } from '../../../src/components/settings';
import { defaultAppearance } from '../../../src/styles/theme';

const CONFIG = '{\n  "mcpServers": {\n    "Home Capital": {}\n  }\n}';

const backups = { state: null, refusal: null, onChange: vi.fn(), onChooseFolder: vi.fn(), onRunNow: vi.fn() };

const updates = {
  state: null,
  onCheck: vi.fn(),
  onInstall: vi.fn(),
  onReleaseNotes: vi.fn(),
  onAutomaticChange: vi.fn(),
};

function Kept({ onCopy = () => Promise.resolve(true), refusal = null }: Partial<ClaudeMcpProps>) {
  const [access, setAccess] = useState<ClaudeAccess>({
    rules: 'write',
    formats: 'read',
    records: 'read',
    tables: 'read',
    reports: 'off',
  });
  return (
    <SettingsDialog
      appearance={defaultAppearance}
      onAppearanceChange={() => {}}
      backups={backups}
      banks={bankProps()}
      updates={updates}
      claude={{
        state: { access, config: CONFIG, config_file: '/Users/me/claude_desktop_config.json' },
        refusal,
        onChange: (patch) => setAccess((shown) => ({ ...shown, ...patch })),
        onCopy,
      }}
      initialPage="claude"
      onClose={() => {}}
    />
  );
}

async function open(props: Partial<ClaudeMcpProps> = {}) {
  const screen = await render(<Kept {...props} />);
  return screen.getByRole('dialog', { name: 'Settings' });
}

describe('SettingsDialog, the page Claude MCP', () => {
  it('shows Off, Read, and Write for rules, formats, and expenses and incomes, and Off and Read for other data tables and reports', async () => {
    const settings = await open();

    for (const name of ['Classification Rules', 'Statement Formats', 'Expenses & Incomes'])
      await expect.element(settings.getByRole('group', { name }).getByRole('radio', { name: 'Write' })).toBeVisible();
    for (const name of ['Other Data Tables', 'Reports']) {
      await expect.element(settings.getByRole('group', { name }).getByRole('radio', { name: 'Read' })).toBeVisible();
      expect(settings.getByRole('group', { name }).getByRole('radio', { name: 'Write' }).query()).toBeNull();
    }
    await expect
      .element(settings.getByRole('group', { name: 'Classification Rules' }).getByRole('radio', { name: 'Write' }))
      .toBeChecked();
    await expect
      .element(settings.getByRole('group', { name: 'Reports' }).getByRole('radio', { name: 'Off' }))
      .toBeChecked();
  });

  it('turning Classification Rules from Write to Off turns Read off with it', async () => {
    const settings = await open();
    const rules = settings.getByRole('group', { name: 'Classification Rules' });

    await rules.getByRole('radio', { name: 'Off' }).click();

    await expect.element(rules.getByRole('radio', { name: 'Off' })).toBeChecked();
    await expect.element(rules.getByRole('radio', { name: 'Read' })).not.toBeChecked();
    await expect.element(rules.getByRole('radio', { name: 'Write' })).not.toBeChecked();
  });

  it('Add to Claude Desktop shows the config and its file, and Copy copies the config', async () => {
    const onCopy = vi.fn(() => Promise.resolve(true));
    const settings = await open({ onCopy });

    await expect.element(settings.getByText('"Home Capital"', { exact: false })).toBeVisible();
    await expect.element(settings.getByText('/Users/me/claude_desktop_config.json')).toBeVisible();
    await settings.getByRole('button', { name: 'Copy' }).click();

    expect(onCopy).toHaveBeenCalledWith(CONFIG);
    await expect.element(settings.getByText('Copied')).toBeVisible();
  });

  it('shows the refusal when the state of the app could not be read', async () => {
    const screen = await render(
      <SettingsDialog
        appearance={defaultAppearance}
        onAppearanceChange={() => {}}
        backups={backups}
        banks={bankProps()}
        updates={updates}
        claude={{ state: null, refusal: 'HomeCapital could not read the settings', onChange: vi.fn(), onCopy: vi.fn() }}
        initialPage="claude"
        onClose={() => {}}
      />,
    );

    await expect
      .element(screen.getByRole('dialog', { name: 'Settings' }).getByRole('alert'))
      .toHaveTextContent('HomeCapital could not read the settings');
  });

  it('the switches of all five rows start at one place, with no label above them', async () => {
    const settings = await open();
    const rows = ['Classification Rules', 'Statement Formats', 'Expenses & Incomes', 'Other Data Tables', 'Reports'];
    const offOf = (row: string) =>
      settings.getByRole('group', { name: row }).getByRole('radio', { name: 'Off' }).element().getBoundingClientRect();

    await expect.element(settings.getByRole('group', { name: 'Reports' }).first()).toBeVisible();
    expect(new Set(rows.map((row) => Math.round(offOf(row).left))).size).toBe(1);
    expect(new Set(rows.map((row) => Math.round(offOf(row).top - offOf(row).height))).size).toBe(5);
    for (const row of rows)
      expect(settings.getByRole('group', { name: row }).first().element().textContent?.split(row).length).toBe(2);
  });

  it('shows a refusal of the app', async () => {
    const settings = await open({ refusal: 'Reports can be off or read' });

    await expect.element(settings.getByRole('alert')).toHaveTextContent('Reports can be off or read');
  });
});
