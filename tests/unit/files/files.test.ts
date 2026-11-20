import { describe, expect, it, vi } from 'vitest';
import Papa from 'papaparse';
import { FileService } from '@services';
import type { ChooseSavePath, WriteText } from '@services';

/** A FileService whose dialog answers `path` and whose writes are recorded. */
function newService(path: string | null = '/home/me/categories.csv') {
  const written: { path: string; text: string }[] = [];
  const write = vi.fn<WriteText>((to, text) => {
    written.push({ path: to, text });
    return Promise.resolve();
  });
  const choose = vi.fn<ChooseSavePath>(() => Promise.resolve(path));
  return { service: new FileService(choose, write), written, choose };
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
    const write = vi.fn<WriteText>(() => Promise.reject(new Error('EACCES: permission denied')));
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
