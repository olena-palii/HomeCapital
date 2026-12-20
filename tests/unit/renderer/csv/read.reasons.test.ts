import { describe, expect, it } from 'vitest';
import { readCsv } from '../../../../src/csv';

const byteOrderMark = [0xef, 0xbb, 0xbf];

const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

describe('readCsv reasons', () => {
  it('drops the UTF-8 byte order mark before decoding: a Windows encoding would read it as letters such as "п»ї" before the first header', () => {
    const bytes = Uint8Array.from([...byteOrderMark, ...ascii('Name,Type\nFood,expenses\n')]);

    for (const encoding of ['windows-1251', 'windows-1252', 'windows-1250'] as const) {
      const { rows } = readCsv(bytes, { encoding });
      expect(rows[0]).toEqual(['Name', 'Type']);
    }
    expect(new TextDecoder('windows-1251').decode(Uint8Array.from(byteOrderMark))).toBe('п»ї');
  });
});
