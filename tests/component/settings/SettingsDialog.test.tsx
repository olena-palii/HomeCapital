import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { SettingsDialog } from '../../../src/components/settings';
import type { BackupAttempt, BackupsProps, BackupsState, UpdatesProps } from '../../../src/components/settings';
import { tokenColor } from '../token-color';
import { defaultTestViewport, viewportOfOpeningAppWindow } from '../viewport';
import { bankProps } from './bank-props';

const noClaude = { state: null, refusal: null, onChange: () => {}, onCopy: () => Promise.resolve(true) };
import { defaultAppearance } from '../../../src/styles/theme';

const onWithMorningBackupAndFailedAttemptHourLater: BackupsState = {
  enabled: true,
  folder: '/Users/me/Documents/Home Capital Backups',
  frequency: 'daily',
  keep: 3,
  last_backup: new Date(2026, 11, 16, 9, 12, 34).toISOString(),
  last_attempt: {
    at: new Date(2026, 11, 16, 10, 12, 5).toISOString(),
    ok: false,
    message: 'folder not found',
  },
};

function backups(
  state: BackupsState | null = onWithMorningBackupAndFailedAttemptHourLater,
  refusal: string | null = null,
): BackupsProps {
  return { state, refusal, onChange: vi.fn(), onChooseFolder: vi.fn(), onRunNow: vi.fn(() => Promise.resolve(null)) };
}

const noUpdates: UpdatesProps = {
  state: null,
  onCheck: () => {},
  onInstall: () => {},
  onReleaseNotes: () => {},
  onAutomaticChange: () => {},
};

async function openBackups(props: BackupsProps) {
  const screen = await render(
    <SettingsDialog
      appearance={defaultAppearance}
      onAppearanceChange={() => {}}
      backups={props}
      banks={bankProps()}
      claude={noClaude}
      updates={noUpdates}
      initialPage="backups"
      onClose={() => {}}
    />,
  );
  return screen.getByRole('dialog', { name: 'Settings' });
}

beforeEach(viewportOfOpeningAppWindow);

afterEach(defaultTestViewport);

describe('SettingsDialog, the page Bank API', () => {
  it('Settings opens Bank API from its menu', async () => {
    const screen = await render(
      <SettingsDialog
        appearance={defaultAppearance}
        onAppearanceChange={() => {}}
        backups={backups()}
        banks={bankProps()}
        claude={noClaude}
        updates={noUpdates}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    const menu = dialog.getByRole('navigation', { name: 'Settings' });
    const labels = menu
      .getByRole('button')
      .elements()
      .map((button) => button.textContent);

    await menu.getByRole('button', { name: 'Bank API' }).click();

    expect(labels).toEqual(['Appearance', 'General', 'Backups', 'Bank API', 'Claude MCP']);
    await expect.element(dialog.getByRole('group', { name: 'Monobank' })).toBeVisible();
  });
});

describe('SettingsDialog, the page General', () => {
  it('shows Updates above Offers', async () => {
    const screen = await render(
      <SettingsDialog
        appearance={defaultAppearance}
        onAppearanceChange={() => {}}
        backups={backups()}
        banks={bankProps()}
        claude={noClaude}
        updates={{
          ...noUpdates,
          state: {
            version: '1.1.0',
            automatic: true,
            status: 'latest',
            available: null,
            percent: null,
            failure: null,
            installs: 'restart',
          },
        }}
        initialPage="general"
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Settings' });

    const groups = dialog
      .getByRole('heading', { level: 3 })
      .elements()
      .map((heading) => heading.textContent);
    expect(groups).toEqual(['Updates', 'Offers']);
    await expect.element(dialog.getByRole('group', { name: 'Version 1.1.0' })).toBeVisible();
  });
});

describe('SettingsDialog, the page Backups', () => {
  it('says the backups are paused while the demo is open, and Back up now is disabled', async () => {
    const settings = await openBackups({ ...backups(), paused: true });

    await expect.element(settings.getByText('Paused while the demo is open')).toBeVisible();
    await expect.element(settings.getByRole('button', { name: 'Back up now' })).toBeDisabled();
  });

  it('says nothing of a pause while the own data is open', async () => {
    const settings = await openBackups(backups());

    await expect.element(settings.getByRole('button', { name: 'Back up now' })).toBeEnabled();
    expect(settings.getByText('Paused while the demo is open').query()).toBeNull();
  });

  it('shows the settings, Last backup, and Last attempt with its reason', async () => {
    const settings = await openBackups(backups());

    const menu = settings.getByRole('navigation', { name: 'Settings' });
    await expect.element(menu.getByRole('button', { name: 'Backups' })).toHaveAttribute('aria-current', 'page');
    await expect.element(settings.getByRole('switch', { name: 'Back up on a schedule' })).toBeChecked();
    const row = (name: string) => settings.getByRole('group', { name });
    await expect.element(row('Folder').getByText('/Users/me/Documents/Home Capital Backups')).toBeVisible();
    await expect.element(settings.getByRole('combobox', { name: 'Frequency' })).toHaveTextContent('Daily');
    await expect.element(settings.getByRole('textbox', { name: 'Keep' })).toHaveValue('3');
    await expect.element(row('Last backup').getByText('2026-12-16 09:12:34')).toBeVisible();
    await expect.element(row('Last attempt').getByText('2026-12-16 10:12:05')).toBeVisible();
    await expect.element(row('Last attempt').getByText('Failed: folder not found')).toBeVisible();
  });

  it('Keep is a text field 80px wide', async () => {
    const settings = await openBackups(backups());

    expect(settings.getByRole('textbox', { name: 'Keep' }).element().getBoundingClientRect().width).toBe(80);
  });

  it('shows a schedule never set: off, no folder, and no backup yet', async () => {
    const settings = await openBackups(
      backups({
        ...onWithMorningBackupAndFailedAttemptHourLater,
        enabled: false,
        folder: null,
        last_backup: null,
        last_attempt: null,
      }),
    );

    await expect.element(settings.getByRole('switch', { name: 'Back up on a schedule' })).not.toBeChecked();
    const row = (name: string) => settings.getByRole('group', { name });
    await expect.element(row('Folder').getByText('No folder')).toBeVisible();
    await expect.element(row('Last backup').getByText('None')).toBeVisible();
    await expect.element(row('Last attempt').getByText('None')).toBeVisible();
  });

  it('turns the schedule on and off, chooses the folder, changes Frequency and Keep, and runs Back up now', async () => {
    const props = backups({ ...onWithMorningBackupAndFailedAttemptHourLater, enabled: false });
    const settings = await openBackups(props);

    await settings.getByRole('switch', { name: 'Back up on a schedule' }).click();
    await settings.getByRole('button', { name: 'Choose...' }).click();
    await settings.getByRole('combobox', { name: 'Frequency' }).click();
    await page.getByRole('option', { name: 'Weekly' }).click();
    await settings.getByRole('textbox', { name: 'Keep' }).fill('5');
    await settings.getByRole('button', { name: 'Back up now' }).click();

    expect(vi.mocked(props.onChange).mock.calls).toEqual([
      [{ enabled: true }],
      [{ frequency: 'weekly' }],
      [{ keep: 5 }],
    ]);
    expect(props.onChooseFolder).toHaveBeenCalledOnce();
    expect(props.onRunNow).toHaveBeenCalledOnce();
  });

  it('turns a schedule that is on off', async () => {
    const props = backups();
    const settings = await openBackups(props);

    await settings.getByRole('switch', { name: 'Back up on a schedule' }).click();

    expect(props.onChange).toHaveBeenCalledWith({ enabled: false });
  });

  async function runNowAnsweringWhenTestCallsAnswer() {
    let answer: (attempt: BackupAttempt | null) => void = () => {};
    const props = backups();
    props.onRunNow = vi.fn(() => new Promise<BackupAttempt | null>((resolve) => (answer = resolve)));
    const settings = await openBackups(props);
    return { props, settings, answer: (attempt: BackupAttempt | null) => answer(attempt) };
  }
  const succeeded: BackupAttempt = { at: new Date(2026, 11, 17, 9, 12, 34).toISOString(), ok: true, message: null };
  const failed: BackupAttempt = { at: succeeded.at, ok: false, message: 'folder not found' };
  const result = (settings: Awaited<ReturnType<typeof openBackups>>) =>
    settings.getByRole('status', { name: 'Result of Back up now' });

  it('Back up now shows Backing up..., disabled, until its answer and for at least one second', async () => {
    const { props, settings, answer } = await runNowAnsweringWhenTestCallsAnswer();

    const clicked = Date.now();
    await settings.getByRole('button', { name: 'Back up now' }).click();
    const running = settings.getByRole('button', { name: 'Backing up...' });
    await expect.element(running).toBeDisabled();
    await running.click({ force: true });
    expect(props.onRunNow).toHaveBeenCalledOnce();

    answer(succeeded);
    await expect.element(running).toBeDisabled();
    await expect.element(settings.getByRole('button', { name: 'Back up now' }), { timeout: 3000 }).toBeEnabled();
    expect(Date.now() - clicked).toBeGreaterThanOrEqual(1000);
  });

  it('Back up now waits for a slow answer longer than one second', async () => {
    const { settings, answer } = await runNowAnsweringWhenTestCallsAnswer();

    await settings.getByRole('button', { name: 'Back up now' }).click();
    await new Promise((resolve) => setTimeout(resolve, 1300));
    await expect.element(settings.getByRole('button', { name: 'Backing up...' })).toBeDisabled();

    answer(succeeded);
    await expect.element(settings.getByRole('button', { name: 'Back up now' })).toBeEnabled();
  });

  it('shows the success of Back up now to its right in success-text, and clears it at the next click', async () => {
    const { settings, answer } = await runNowAnsweringWhenTestCallsAnswer();
    const button = settings.getByRole('button', { name: 'Back up now' });
    await button.click();
    answer(succeeded);

    await expect.element(result(settings), { timeout: 3000 }).toHaveTextContent('Backup created at 09:12:34');
    const text = result(settings).getByText('Backup created at 09:12:34');
    expect(getComputedStyle(text.element()).color).toBe(tokenColor('success-text'));
    expect(result(settings).element().querySelector('svg.lucide-check')).not.toBeNull();
    const shown = result(settings).element().getBoundingClientRect();
    expect(shown.left).toBeGreaterThan(button.element().getBoundingClientRect().right);

    await button.click();
    await expect.element(settings.getByRole('button', { name: 'Backing up...' })).toBeDisabled();
    expect(result(settings).element().textContent).toBe('');
  });

  it('shows the failure of Back up now to its right in danger-text', async () => {
    const { settings, answer } = await runNowAnsweringWhenTestCallsAnswer();
    await settings.getByRole('button', { name: 'Back up now' }).click();
    answer(failed);

    await expect.element(result(settings), { timeout: 3000 }).toHaveTextContent('Failed: folder not found');
    const text = result(settings).getByText('Failed: folder not found');
    expect(getComputedStyle(text.element()).color).toBe(tokenColor('danger-text'));
    expect(result(settings).element().querySelector('svg.lucide-x')).not.toBeNull();
  });

  it('shows no result of a refused Back up now', async () => {
    const { settings, answer } = await runNowAnsweringWhenTestCallsAnswer();
    await settings.getByRole('button', { name: 'Back up now' }).click();
    answer(null);

    await expect.element(settings.getByRole('button', { name: 'Back up now' }), { timeout: 3000 }).toBeEnabled();
    expect(result(settings).element().textContent).toBe('');
  });

  it('shows the refusal of a change or of Back up now', async () => {
    const settings = await openBackups(backups(onWithMorningBackupAndFailedAttemptHourLater, 'Choose a folder first'));

    await expect.element(settings.getByRole('alert')).toHaveTextContent('Choose a folder first');
  });
});
