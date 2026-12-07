import { writeFile } from 'node:fs/promises';
import Papa from 'papaparse';
import { errorNotPng } from './core';
import type { Result } from './core';

/** Asks where to save a file; `null` when the user cancels. Main passes the system save dialog; tests pass a fake. */
export type ChooseSavePath = (defaultName: string) => Promise<string | null>;

/** Where a file was saved, or that the user canceled. */
export type SaveFileResult = { saved: true; path: string } | { saved: false };

/** Writes text or bytes to a file. */
export type WriteFile = (path: string, data: string | Uint8Array) => Promise<void>;

/** How a PNG image starts as a data URL. */
const pngPrefix = 'data:image/png;base64,';

/** Saving files the user asked for, through a dialog the caller provides. */
export class FileService {
  constructor(
    private readonly chooseSavePath: ChooseSavePath,
    private readonly write: WriteFile = (path, data) =>
      typeof data === 'string' ? writeFile(path, data, 'utf8') : writeFile(path, data),
  ) {}

  /**
   * Asks where to save, then writes the rows as CSV: UTF-8 with a byte order mark, comma-separated, quoted where needed.
   * @param defaultName - file name the dialog starts with, for example `categories-2026-11-20.csv`.
   * @param rows - header row first.
   * @returns the path written, `{ saved: false }` when the user canceled, or the write error as an issue.
   */
  async saveCsv(defaultName: string, rows: string[][]): Promise<Result<SaveFileResult>> {
    // The byte order mark tells Excel the file is UTF-8, so Cyrillic names open correctly.
    return this.save(defaultName, `\uFEFF${Papa.unparse(rows)}`);
  }

  /**
   * Asks where to save, then writes the image.
   * @param defaultName - file name the dialog starts with, for example `expenses-pie-chart-2025-EUR.png`.
   * @param dataUrl - the image as `data:image/png;base64,...`.
   * @returns the path written, `{ saved: false }` when the user canceled, or an issue when `dataUrl` is not a PNG data
   *   URL or the write fails.
   */
  async savePng(defaultName: string, dataUrl: string): Promise<Result<SaveFileResult>> {
    if (!dataUrl.startsWith(pngPrefix)) return { ok: false, issues: [{ message: errorNotPng }] };
    return this.save(defaultName, Buffer.from(dataUrl.slice(pngPrefix.length), 'base64'));
  }

  /**
   * Asks where to save, then writes the text as UTF-8.
   * @param defaultName - file name the dialog starts with, for example `statement-formats-2026-12-06.json`.
   * @param text - the text of the file.
   * @returns the path written, `{ saved: false }` when the user canceled, or the write error as an issue.
   */
  async saveText(defaultName: string, text: string): Promise<Result<SaveFileResult>> {
    return this.save(defaultName, text);
  }

  /** Asks where to save, then writes the data there. */
  private async save(defaultName: string, data: string | Uint8Array): Promise<Result<SaveFileResult>> {
    const path = await this.chooseSavePath(defaultName);
    if (path === null) return { ok: true, data: { saved: false } };
    try {
      await this.write(path, data);
    } catch (error) {
      return { ok: false, issues: [{ message: error instanceof Error ? error.message : String(error) }] };
    }
    return { ok: true, data: { saved: true, path } };
  }
}
