import { describe, expect, it, vi } from 'vitest';
import Papa from 'papaparse';
import { FileService } from '@services';
import type { ChooseSavePath, WriteFile } from '@services';

/** A FileService whose dialog answers `path` and whose writes are recorded. */
function newService(path: string | null = '/home/me/categories.csv') {
  const written: { path: string; text: string }[] = [];
  const bytes: { path: string; data: Uint8Array }[] = [];
  const write = vi.fn<WriteFile>((to, data) => {
    if (typeof data === 'string') written.push({ path: to, text: data });
    else bytes.push({ path: to, data });
    return Promise.resolve();
  });
  const choose = vi.fn<ChooseSavePath>(() => Promise.resolve(path));
  return { service: new FileService(choose, write), written, bytes, choose };
}

describe('FileService.saveCsv', () => {
  it('writes the rows to the chosen path as CSV with a UTF-8 byte order mark, and returns the path', async () => {
    const { service, written } = newService();

    const result = await service.saveCsv('categories-2026-11-20.csv', [
      ['Name', 'Type'],
      ['Їжа', 'expenses'],
    ]);

    expect(result).toEqual({ ok: true, data: { saved: true, path: '/home/me/categories.csv' } });
    expect(written).toEqual([{ path: '/home/me/categories.csv', text: '﻿Name,Type\r\nЇжа,expenses' }]);
  });

  it('quotes a cell with a comma, a quote, or a line break, so the file reads back to the same rows', async () => {
    const { service, written } = newService();
    const rows = [['Name'], ['Bills, utilities'], ['The "big" one'], ['Two\nlines']];

    await service.saveCsv('categories.csv', rows);

    const text = written[0].text.slice(1);
    expect(Papa.parse<string[]>(text).data).toEqual(rows);
  });

  it('when the user cancels, nothing is written and the result says it was not saved', async () => {
    const { service, written } = newService(null);

    const result = await service.saveCsv('categories.csv', [['Name'], ['Food']]);

    expect(result).toEqual({ ok: true, data: { saved: false } });
    expect(written).toEqual([]);
  });

  it('a failed write returns its message as an issue', async () => {
    const write = vi.fn<WriteFile>(() => Promise.reject(new Error('EACCES: permission denied')));
    const service = new FileService(() => Promise.resolve('/locked/categories.csv'), write);

    const result = await service.saveCsv('categories.csv', [['Name']]);

    expect(result).toEqual({ ok: false, issues: [{ message: 'EACCES: permission denied' }] });
  });

  it('the dialog starts with the given file name', async () => {
    const { service, choose } = newService();

    await service.saveCsv('categories-2026-11-20.csv', [['Name']]);

    expect(choose).toHaveBeenCalledWith('categories-2026-11-20.csv');
  });
});

describe('FileService.savePng', () => {
  // The first bytes of every PNG file.
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const dataUrl = `data:image/png;base64,${Buffer.from(signature).toString('base64')}`;

  it('writes the bytes of the PNG data URL to the chosen path, and returns the path', async () => {
    const { service, bytes, choose } = newService('/home/me/expenses.png');

    const result = await service.savePng('expenses-pie-chart-2025-EUR.png', dataUrl);

    expect(result).toEqual({ ok: true, data: { saved: true, path: '/home/me/expenses.png' } });
    expect(choose).toHaveBeenCalledWith('expenses-pie-chart-2025-EUR.png');
    expect(bytes.map(({ path, data }) => ({ path, data: [...data] }))).toEqual([
      { path: '/home/me/expenses.png', data: signature },
    ]);
  });

  it('a canceled dialog writes nothing and returns saved: false', async () => {
    const { service, bytes } = newService(null);

    expect(await service.savePng('expenses.png', dataUrl)).toEqual({ ok: true, data: { saved: false } });
    expect(bytes).toEqual([]);
  });

  it('a data URL that is not a PNG is an issue and writes nothing; a failed write returns its message', async () => {
    const { service, bytes } = newService('/home/me/expenses.png');
    expect(await service.savePng('expenses.png', 'data:image/jpeg;base64,/9j/')).toEqual({
      ok: false,
      issues: [{ message: 'The image is not a PNG' }],
    });
    expect(bytes).toEqual([]);

    const write = vi.fn<WriteFile>(() => Promise.reject(new Error('EACCES: permission denied')));
    const locked = new FileService(() => Promise.resolve('/locked/expenses.png'), write);
    expect(await locked.savePng('expenses.png', dataUrl)).toEqual({
      ok: false,
      issues: [{ message: 'EACCES: permission denied' }],
    });
  });
});
