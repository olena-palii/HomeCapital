/**
 * App-wide log: one file per launch, `main-YYYY-MM-DD-HH-mm-ss.log`, lines `[YYYY-MM-DD HH:mm:ss.SSS] [LEVEL] message`.
 * Never imports `electron`, so code that logs still runs in plain Node; `main.ts` passes the folder to `initLog`.
 * Log where a failure is already handled, with a direct call; pass `err` to `log.error` only for unexpected errors.
 */
import fs from 'node:fs';
import path from 'node:path';
import dayjs from 'dayjs';

/** How many launch files are kept, counting the current one. */
const KEEP_FILES = 30;

/** This launch's log file; unset until `initLog`, so nothing is written before it. */
let file: string | undefined;

/**
 * Starts this launch's log file and removes the oldest launch files beyond `KEEP_FILES`.
 * @param dir - folder for log files; created if missing.
 */
export function initLog(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  // Names hold the launch time, so name order is age order.
  const older = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith('main-') && name.endsWith('.log'))
    .sort();
  for (const name of older.slice(0, Math.max(0, older.length - (KEEP_FILES - 1)))) {
    fs.rmSync(path.join(dir, name), { force: true });
  }
  file = path.join(dir, `main-${dayjs().format('YYYY-MM-DD-HH-mm-ss')}.log`);
}

/**
 * Appends one line to this launch's file.
 * @param level - severity shown in the line.
 * @param message - text of the line.
 */
function write(level: 'ERROR' | 'WARN' | 'INFO', message: string): void {
  if (!file) return;
  const line = `[${dayjs().format('YYYY-MM-DD HH:mm:ss.SSS')}] [${level}] ${message}`;
  if (level === 'ERROR') console.error(line);
  try {
    fs.appendFileSync(file, `${line}\n`);
  } catch {
    // Logging must never break the app (disk full, folder removed).
  }
}

/**
 * @param err - any thrown value.
 * @returns the stack when there is one, otherwise the message or the value as text.
 */
function errorText(err: unknown): string {
  return err instanceof Error ? (err.stack ?? err.message) : String(err);
}

/** App-wide log. */
export const log = {
  /**
   * @param message - what failed.
   * @param err - the caught error; its stack is appended. Pass it only for unexpected errors.
   */
  error: (message: string, err?: unknown) =>
    write('ERROR', err === undefined ? message : `${message}: ${errorText(err)}`),
  warn: (message: string) => write('WARN', message),
  info: (message: string) => write('INFO', message),
};
