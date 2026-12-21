import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { UpdatesGroup } from '../../../src/components/settings/UpdatesGroup';
import type { UpdatesProps, UpdatesState } from '../../../src/components/settings/UpdatesGroup';

const idle: UpdatesState = {
  version: '1.1.0',
  automatic: true,
  status: 'idle',
  available: null,
  percent: null,
  failure: null,
  installs: 'restart',
};

function props(state: Partial<UpdatesState> = {}): UpdatesProps {
  return {
    state: { ...idle, ...state },
    onCheck: vi.fn(),
    onInstall: vi.fn(),
    onReleaseNotes: vi.fn(),
    onAutomaticChange: vi.fn(),
  };
}

async function group(given: UpdatesProps) {
  const screen = await render(<UpdatesGroup {...given} />);
  return screen.getByRole('region', { name: 'Updates' });
}

describe('UpdatesGroup', () => {
  it.each<[string, Partial<UpdatesState>, string, string, boolean]>([
    ['idle', {}, '', 'Check for updates', true],
    ['checking', { status: 'checking' }, 'Checking...', 'Check for updates', false],
    ['latest', { status: 'latest' }, 'You have the latest version.', 'Check for updates', true],
    [
      'downloading',
      { status: 'downloading', available: '1.2.0', percent: 45 },
      'Downloading 1.2.0... 45%',
      'Check for updates',
      false,
    ],
    ['ready', { status: 'ready', available: '1.2.0' }, "Version 1.2.0 is ready. What's new", 'Restart to update', true],
    [
      'failed',
      { status: 'failed', failure: 'offline' },
      'Could not check for updates: offline',
      'Check for updates',
      true,
    ],
  ])('shows the version, the line, and the button while %s', async (_, state, line, button, enabled) => {
    const updates = await group(props(state));

    const version = updates.getByRole('group', { name: 'Version 1.1.0' });
    await expect.element(version.getByRole('status')).toHaveTextContent(line);
    const shown = version.getByRole('button', { name: button });
    if (enabled) await expect.element(shown).toBeEnabled();
    else await expect.element(shown).toBeDisabled();
  });

  it("Check for updates, Restart to update, What's new, and the switch call their actions", async () => {
    const latest = props({ status: 'latest' });
    const ready = props({ status: 'ready', available: '1.2.0' });
    const latestGroup = await group(latest);
    await latestGroup.getByRole('button', { name: 'Check for updates' }).click();
    await latestGroup.getByRole('switch', { name: 'Check for updates automatically' }).click();
    const readyScreen = await render(<UpdatesGroup {...ready} />);
    const readyGroup = readyScreen.getByRole('region', { name: 'Updates' }).last();

    await readyGroup.getByRole('button', { name: 'Restart to update' }).click();
    await readyGroup.getByRole('button', { name: "What's new" }).click();

    expect(latest.onCheck).toHaveBeenCalledOnce();
    expect(latest.onAutomaticChange).toHaveBeenCalledWith(false);
    expect(ready.onInstall).toHaveBeenCalledOnce();
    expect(ready.onReleaseNotes).toHaveBeenCalledOnce();
  });

  it.each<[UpdatesState['status'], string]>([['not-packaged', 'Only in the installed app.']])(
    'while %s says why, and the button and the switch are disabled',
    async (status, line) => {
      const updates = await group(props({ status }));

      await expect.element(updates.getByRole('status')).toHaveTextContent(line);
      await expect.element(updates.getByRole('button', { name: 'Check for updates' })).toBeDisabled();
      await expect.element(updates.getByRole('switch', { name: 'Check for updates automatically' })).toBeDisabled();
    },
  );

  it('offers Install update, which opens the installer, where the update installs by an installer', async () => {
    const given = props({ status: 'ready', available: '1.2.0', installs: 'installer' });
    const updates = await group(given);

    await updates.getByRole('button', { name: 'Install update' }).click();

    expect(given.onInstall).toHaveBeenCalledOnce();
    expect(updates.getByRole('button', { name: 'Restart to update' }).elements()).toHaveLength(0);
  });
});
