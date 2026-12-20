import fs from 'node:fs';
import path from 'node:path';
import dayjs from 'dayjs';

const MAX_LOG_FILES_WITH_CURRENT = 30;

let fileUnsetUntilInitLog: string | undefined;

const loggingNeverBreaksTheApp = (): void => {};

export function initLog(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  const olderByLaunchTimeInName = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith('main-') && name.endsWith('.log'))
    .sort();
  for (const name of olderByLaunchTimeInName.slice(
    0,
    Math.max(0, olderByLaunchTimeInName.length - (MAX_LOG_FILES_WITH_CURRENT - 1)),
  )) {
    fs.rmSync(path.join(dir, name), { force: true });
  }
  fileUnsetUntilInitLog = path.join(dir, `main-${dayjs().format('YYYY-MM-DD-HH-mm-ss')}.log`);
}

function write(level: 'ERROR' | 'WARN' | 'INFO', message: string): void {
  if (!fileUnsetUntilInitLog) return;
  const line = `[${dayjs().format('YYYY-MM-DD HH:mm:ss.SSS')}] [${level}] ${message}`;
  if (level === 'ERROR') console.error(line);
  try {
    fs.appendFileSync(fileUnsetUntilInitLog, `${line}\n`);
  } catch {
    loggingNeverBreaksTheApp();
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? (err.stack ?? err.message) : String(err);
}

export const log = {
  error: (message: string, err?: unknown) =>
    write('ERROR', err === undefined ? message : `${message}: ${errorText(err)}`),
  warn: (message: string) => write('WARN', message),
  info: (message: string) => write('INFO', message),
};
