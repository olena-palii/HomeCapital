import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { tempFolder } from '../db/files';
import { FakeInstaller, FakeUpdater } from './fake-updater';
import { AppUpdates } from '../../../electron/app-updates';
import type { Installable } from '../../../electron/app-updates';
import { SettingsFile } from '../../../electron/settings-file';

const temp = tempFolder();

function setup(installable: Installable = 'yes') {
  const updater = new FakeUpdater();
  const clock = { now: new Date(2026, 11, 21, 9, 0) };
  const start = () =>
    new AppUpdates({
      updater,
      settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'updates'),
      version: '1.1.0',
      installable,
      clock: () => clock.now,
    });
  return { updater, clock, updates: start(), start };
}

describe('AppUpdates.tick', () => {
  it('checks at the first tick, and a found update that downloads ends ready with its version', () => {
    const { updater, updates } = setup();

    updates.tick();
    updater.finds('1.2.0');
    updater.downloaded('1.2.0');

    expect(updates.state()).toMatchObject({ version: '1.1.0', status: 'ready', available: '1.2.0' });
  });

  it('ends latest when the check finds nothing newer', () => {
    const { updater, updates } = setup();

    updates.tick();
    updater.findsNothing();

    expect(updates.state()).toMatchObject({ status: 'latest', available: null });
  });

  it('reports the version found and the whole percent of its download while it downloads', () => {
    const { updater, updates } = setup();

    updates.tick();
    updater.finds('1.2.0');
    updater.progress(45.6);

    expect(updates.state()).toMatchObject({ status: 'downloading', available: '1.2.0', percent: 45 });
  });

  it('ends failed with a short reason, and the next tick checks again', async () => {
    const { updater, updates } = setup();

    updates.tick();
    updater.fails('net::ERR_INTERNET_DISCONNECTED\n    at SimpleURLLoaderWrapper');
    await Promise.resolve();
    const failed = updates.state();
    updates.tick();

    expect(failed).toMatchObject({ status: 'failed', failure: 'offline' });
    expect(updates.state()).toMatchObject({ status: 'checking', failure: null });
  });

  it.each([
    ['net::ERR_NAME_NOT_RESOLVED', 'GitHub did not answer'],
    ['connect ETIMEDOUT 140.82.121.4:443', 'GitHub did not answer'],
    ['HttpError: 404 Not Found\n"method: GET url: https://github.com/..."', 'HttpError: 404 Not Found'],
  ])('tells the failure %j as %j', async (message, reason) => {
    const { updater, updates } = setup();

    updates.tick();
    updater.fails(message);
    await Promise.resolve();

    expect(updates.state().failure).toBe(reason);
  });

  it('checks again only 24 hours after the last check that found nothing', () => {
    const { updater, clock, updates } = setup();
    const at = (hours: number) => new Date(2026, 11, 21, 9 + hours, 0);

    updates.tick();
    updater.findsNothing();
    clock.now = at(23);
    updates.tick();
    const checksWithin24Hours = updater.checks;
    clock.now = at(24);
    updates.tick();

    expect(checksWithin24Hours).toBe(1);
    expect(updater.checks).toBe(2);
  });

  it('does not check while Automatic is off', () => {
    const { updater, updates } = setup();

    updates.setAutomatic(false);
    updates.tick();

    expect(updater.checks).toBe(0);
  });
});

describe('AppUpdates.check', () => {
  it('checks while Automatic is off', () => {
    const { updater, updates } = setup();

    updates.setAutomatic(false);
    const state = updates.check();

    expect(updater.checks).toBe(1);
    expect(state.status).toBe('checking');
  });

  const stillChecking = (): void => {};
  it.each<[string, (updater: FakeUpdater) => void]>([
    ['checking', stillChecking],
    ['downloading', (u: FakeUpdater) => u.finds('1.2.0')],
    ['ready', (u: FakeUpdater) => (u.finds('1.2.0'), u.downloaded('1.2.0'))],
  ])('starts no check while %s, and neither does a tick', (status, reach) => {
    const { updater, clock, updates } = setup();
    updates.check();
    reach(updater);
    clock.now = new Date(2026, 11, 23, 9, 0);

    const state = updates.check();
    updates.tick();

    expect(state.status).toBe(status);
    expect(updater.checks).toBe(1);
  });
});

describe('AppUpdates.setAutomatic', () => {
  it('is on without the section updates in settings.json, and a change is kept for the next launch', () => {
    const { updates, start } = setup();
    const automaticOfANewInstall = updates.state().automatic;

    updates.setAutomatic(false);

    expect(automaticOfANewInstall).toBe(true);
    expect(start().state().automatic).toBe(false);
  });

  it('checks at once when turned on', () => {
    const { updater, updates } = setup();
    updates.setAutomatic(false);

    const state = updates.setAutomatic(true);

    expect(state).toMatchObject({ automatic: true, status: 'checking' });
    expect(updater.checks).toBe(1);
  });
});

describe('AppUpdates where it cannot install', () => {
  it.each(['not-packaged'] as const)('says %s and never checks', (installable) => {
    const { updater, updates } = setup(installable);

    updates.tick();
    updates.check();
    updates.setAutomatic(false);
    updates.setAutomatic(true);

    expect(updates.state().status).toBe(installable);
    expect(updater.checks).toBe(0);
  });
});

describe('AppUpdates.install', () => {
  it('quits and installs only once the update is ready', () => {
    const { updater, updates } = setup();
    updates.check();
    updater.finds('1.2.0');

    updates.install();
    const installsWhileDownloading = updater.installs;
    updater.downloaded('1.2.0');
    updates.install();

    expect(installsWhileDownloading).toBe(0);
    expect(updater.installs).toBe(1);
  });
});

describe('AppUpdates.onChanged', () => {
  it('is told every change of the state', () => {
    const { updater, updates } = setup();
    const told: string[] = [];
    updates.onChanged((state) => told.push(`${state.status} ${state.percent ?? ''}`.trim()));

    updates.tick();
    updater.finds('1.2.0');
    updater.progress(50);
    updater.downloaded('1.2.0');

    expect(told).toEqual(['checking', 'downloading', 'downloading 50', 'ready']);
  });
});

describe('AppUpdates with an installer to open, as on macOS', () => {
  function withInstaller() {
    const updater = new FakeUpdater();
    const installer = new FakeInstaller();
    const updates = new AppUpdates({
      updater,
      installer,
      settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'updates'),
      version: '1.1.0',
      installable: 'yes',
      clock: () => new Date(2026, 11, 21, 9, 0),
    });
    return { updater, installer, updates };
  }

  it('downloads the dmg of a found update, tells its percent, and ends ready to install by the installer', async () => {
    const { updater, installer, updates } = withInstaller();

    updates.check();
    updater.finds('1.2.0');
    installer.reaches(40);
    const downloading = updates.state();
    await installer.saves('/updates/HomeCapital-Mac-1.2.0-Installer.dmg');
    await Promise.resolve();

    expect(installer.asked).toEqual([
      { version: '1.2.0', url: 'HomeCapital-Mac-1.2.0-Installer.dmg', sha512: 'sha-of-dmg' },
    ]);
    expect(downloading).toMatchObject({ status: 'downloading', available: '1.2.0', percent: 40 });
    expect(updates.state()).toMatchObject({ status: 'ready', available: '1.2.0', installs: 'installer' });
  });

  it('ends failed with the reason when the dmg cannot be downloaded, and checks again after it', async () => {
    const { updater, installer, updates } = withInstaller();
    updates.check();
    updater.finds('1.2.0');

    await installer.fails('the download is damaged');
    await Promise.resolve();
    const failed = updates.state();
    updates.check();

    expect(failed).toMatchObject({ status: 'failed', failure: 'the download is damaged' });
    expect(updater.checks).toBe(2);
  });

  it('install opens the downloaded dmg and quits, only once it is ready', async () => {
    const { updater, installer, updates } = withInstaller();
    updates.check();
    updater.finds('1.2.0');

    updates.install();
    const openedWhileDownloading = [...installer.opened];
    await installer.saves('/updates/HomeCapital-Mac-1.2.0-Installer.dmg');
    await Promise.resolve();
    updates.install();
    await vi.waitFor(() => expect(installer.quits).toBe(1));

    expect(openedWhileDownloading).toEqual([]);
    expect(installer.opened).toEqual(['/updates/HomeCapital-Mac-1.2.0-Installer.dmg']);
    expect(installer.quits).toBe(1);
    expect(updater.installs).toBe(0);
  });

  it('ends failed when the release has no dmg', () => {
    const { updater, installer, updates } = withInstaller();
    updates.check();

    updater.finds('1.2.0', [{ url: 'HomeCapital-Mac-1.2.0-Installer.zip', sha512: 'sha-of-zip' }]);

    expect(installer.asked).toEqual([]);
    expect(updates.state()).toMatchObject({ status: 'failed', failure: 'the release has no installer for macOS' });
  });

  it('stays open and ends failed when the dmg does not open', async () => {
    const { updater, installer, updates } = withInstaller();
    installer.openFailure = 'Failed to open path';
    updates.check();
    updater.finds('1.2.0');
    await installer.saves('/updates/HomeCapital-Mac-1.2.0-Installer.dmg');
    await Promise.resolve();

    updates.install();
    await vi.waitFor(() => expect(updates.state().status).toBe('failed'));

    expect(updates.state().failure).toBe('the installer did not open: Failed to open path');
    expect(installer.quits).toBe(0);
  });
});
