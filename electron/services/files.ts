import { writeFile } from 'node:fs/promises';
import Papa from 'papaparse';
import type { Result } from './core';

/** Asks where to save a file; `null` when the user cancels. Main passes the system save dialog; tests pass a fake. */
export type ChooseSavePath = (defaultName: string) => Promise<string | null>;

/** Where a file was saved, or that the user canceled. */
export type SaveCsvResult = { saved: true; path: string } | { saved: false };

/** Writes text to a file. */
export type WriteText = (path: string, text: string) => Promise<void>;

/** Saving files the user asked for, through a dialog the caller provides. */
export class FileService {
  constructor(
    private readonly chooseSavePath: ChooseSavePath,
    private readonly write: WriteText = (path, text) => writeFile(path, text, 'utf8'),
  ) {}

  /**
   * Asks where to save, then writes the rows as CSV: UTF-8 with a byte order mark, comma-separated, quoted where needed.
   * @param defaultName - file name the dialog starts with, for example `categories-2026-11-20.csv`.
   * @param rows - header row first.
   * @returns the path written, `{ saved: false }` when the user canceled, or the write error as an issue.
   */
  async saveCsv(defaultName: string, rows: string[][]): Promise<Result<SaveCsvResult>> {
    const path = await this.chooseSavePath(defaultName);
    if (path === null) return { ok: true, data: { saved: false } };
    try {
      // The byte order mark tells Excel the file is UTF-8, so Cyrillic names open correctly.
      await this.write(path, `\uFEFF${Papa.unparse(rows)}`);
    } catch (error) {
      return { ok: false, issues: [{ message: error instanceof Error ? error.message : String(error) }] };
    }
    return { ok: true, data: { saved: true, path } };
  }
}
