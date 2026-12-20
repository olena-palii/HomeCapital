import { writeFile } from 'node:fs/promises';
import Papa from 'papaparse';
import { errorNotPng } from './core';
import type { Result } from './core';

export type ChooseSavePath = (defaultName: string) => Promise<string | null>;

export type SaveFileResult = { saved: true; path: string } | { saved: false };

export type WriteFile = (path: string, data: string | Uint8Array) => Promise<void>;

const PNG_DATA_URL_PREFIX = 'data:image/png;base64,';
export const UTF8_BOM_FOR_EXCEL = '\uFEFF';

export class FileService {
  constructor(
    private readonly chooseSavePath: ChooseSavePath,
    private readonly write: WriteFile = (path, data) =>
      typeof data === 'string' ? writeFile(path, data, 'utf8') : writeFile(path, data),
  ) {}

  async saveCsv(defaultName: string, rows: string[][]): Promise<Result<SaveFileResult>> {
    return this.save(defaultName, `${UTF8_BOM_FOR_EXCEL}${Papa.unparse(rows)}`);
  }

  async savePng(defaultName: string, dataUrl: string): Promise<Result<SaveFileResult>> {
    if (!dataUrl.startsWith(PNG_DATA_URL_PREFIX)) return { ok: false, issues: [{ message: errorNotPng }] };
    return this.save(defaultName, Buffer.from(dataUrl.slice(PNG_DATA_URL_PREFIX.length), 'base64'));
  }

  async saveText(defaultName: string, text: string): Promise<Result<SaveFileResult>> {
    return this.save(defaultName, text);
  }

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
