import { EventEmitter } from 'node:events';

export class FakeUpdater extends EventEmitter {
  checks = 0;
  private failCheck: (error: Error) => void = () => {};

  checkForUpdates(): Promise<null> {
    this.checks += 1;
    this.emit('checking-for-update');
    return new Promise((resolve, reject) => {
      this.failCheck = reject;
      setTimeout(() => resolve(null));
    });
  }

  fails(message: string): void {
    const error = new Error(message);
    this.emit('error', error);
    this.failCheck(error);
  }

  installs = 0;

  quitAndInstall(): void {
    this.installs += 1;
  }

  finds(version: string, files = [{ url: `HomeCapital-Mac-${version}-Installer.dmg`, sha512: 'sha-of-dmg' }]): void {
    this.emit('update-available', { version, files });
  }

  progress(percent: number): void {
    this.emit('download-progress', { percent });
  }

  findsNothing(): void {
    this.emit('update-not-available', { version: '1.1.0' });
  }

  downloaded(version: string): void {
    this.emit('update-downloaded', { version });
  }
}

export class FakeInstaller {
  asked: { version: string; url: string; sha512: string }[] = [];
  opened: string[] = [];
  quits = 0;
  private progress: (percent: number) => void = () => {};
  private finish: (file: string) => void = () => {};
  private fail: (error: Error) => void = () => {};

  download(installer: { version: string; url: string; sha512: string }, onProgress: (percent: number) => void) {
    this.asked.push(installer);
    this.progress = onProgress;
    return new Promise<string>((resolve, reject) => {
      this.finish = resolve;
      this.fail = reject;
    });
  }

  openFailure: string | null = null;

  open(file: string): Promise<string | null> {
    this.opened.push(file);
    return Promise.resolve(this.openFailure);
  }

  quit(): void {
    this.quits += 1;
  }

  reaches(percent: number): void {
    this.progress(percent);
  }

  saves(file: string): Promise<void> {
    this.finish(file);
    return Promise.resolve();
  }

  fails(message: string): Promise<void> {
    this.fail(new Error(message));
    return Promise.resolve();
  }
}
