import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initLog } from '@logger';
import { newRateService } from './helpers';

const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

let dir: string;

/** Contents of every log file in the folder, joined. */
const readLogs = () =>
  fs
    .readdirSync(dir)
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
    .join('');

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-import-log-'));
  initLog(dir);
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('RateService.import logging', () => {
  it('import logs the date and number formats and whether each was guessed or passed', () => {
    const service = newRateService();
    service.import([HEADER, ['10.03.2026', 'USD', 'UAH', '1 234,5']], {
      numberFormat: { decimal: ',', group: ' ' },
    });
    expect(readLogs()).toContain(
      '[INFO] Import formats: date DD.MM.YYYY (guessed), number decimal "," group " " (passed)',
    );
  });
});
