import { describe, expect, it } from 'vitest';
import { readCsv } from '../../../../src/csv';

const utf8 = (text: string) => new TextEncoder().encode(text);

const cp1251OfAsciiAndCyrillic = (text: string) =>
  Uint8Array.from(text, (char) => {
    const code = char.charCodeAt(0);
    return code >= 0x410 && code <= 0x44f ? code - 0x410 + 0xc0 : code;
  });

const cp1252OfAsciiAndLatin1WhoseCodePointsAreTheBytes = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0));

describe('readCsv encoding', () => {
  it('reads a file with a UTF-8 byte order mark as UTF-8, without the mark in the first header', () => {
    const { rows, settings } = readCsv(utf8('﻿Name,Type\nЇжа,expenses\n'));

    expect(settings.encoding).toBe('utf-8');
    expect(rows).toEqual([
      ['Name', 'Type'],
      ['Їжа', 'expenses'],
    ]);
  });

  it('reads a valid UTF-8 file without the mark as UTF-8', () => {
    const { rows, settings } = readCsv(utf8('Name\nCafé\n'));

    expect(settings.encoding).toBe('utf-8');
    expect(rows).toEqual([['Name'], ['Café']]);
  });

  it('detects Cyrillic text in Windows-1251', () => {
    const { rows, settings } = readCsv(cp1251OfAsciiAndCyrillic('Name\nПродукти\nОренда\n'));

    expect(settings.encoding).toBe('windows-1251');
    expect(rows).toEqual([['Name'], ['Продукти'], ['Оренда']]);
  });

  it('detects Western text with accented letters in Windows-1252', () => {
    const { rows, settings } = readCsv(
      cp1252OfAsciiAndLatin1WhoseCodePointsAreTheBytes('Name\nCafé\nGröße\nCrème brûlée\n'),
    );

    expect(settings.encoding).toBe('windows-1252');
    expect(rows).toEqual([['Name'], ['Café'], ['Größe'], ['Crème brûlée']]);
  });

  it('gives a tie between the Windows encodings to 1251, then 1252, then 1250', () => {
    const dashInAllThree = 0x96;
    expect(readCsv(Uint8Array.from([0x4e, 0x61, 0x6d, 0x65, 0x0a, dashInAllThree])).settings.encoding).toBe(
      'windows-1251',
    );
    const lettersAtTheSameBytesIn1252And1250 = 'N\nT\u00fcr\ncaf\u00e9\n';
    expect(
      readCsv(cp1252OfAsciiAndLatin1WhoseCodePointsAreTheBytes(lettersAtTheSameBytesIn1252And1250)).settings.encoding,
    ).toBe('windows-1252');
  });

  it('detects Central European text in Windows-1250, which reads as plausible words in 1252 too: "příliš" is "pøíliš" there, and no Western word has "øí"', () => {
    const czech = Uint8Array.from([0x4e, 0x0a, 0x70, 0xf8, 0xed, 0x6c, 0x69, 0x9a]);
    expect(readCsv(czech)).toMatchObject({ rows: [['N'], ['příliš']], settings: { encoding: 'windows-1250' } });
    const headerOfCzechBankStatement = Uint8Array.from([
      ...[0x53, 0x6d, 0xec, 0x72, 0x20, 0xfa, 0x68, 0x72, 0x61, 0x64, 0x79, 0x3b],
      ...[0xc8, 0xe1, 0x73, 0x74, 0x6b, 0x61, 0x3b],
      ...[0x50, 0xf8, 0xed, 0x63, 0x68, 0x6f, 0x7a, 0xed, 0x3b],
      ...[0x4d, 0xec, 0x6e, 0x61, 0x20, 0xfa, 0xe8, 0x74, 0x75, 0x0a],
    ]);
    expect(readCsv(headerOfCzechBankStatement)).toMatchObject({
      rows: [['Směr úhrady', 'Částka', 'Příchozí', 'Měna účtu']],
      settings: { encoding: 'windows-1250' },
    });
  });

  it('keeps Western text in Windows-1252 when one name with Š stands among many words with two accents side by side', () => {
    const words = Array.from({ length: 30 }, () => 'Cr\u00e8me br\u00fbl\u00e9e cr\u00e9\u00e9').join('\n');
    expect(
      readCsv(cp1252OfAsciiAndLatin1WhoseCodePointsAreTheBytes(`Name\n${words}\n\u0160koda\n`)).settings.encoding,
    ).toBe('windows-1252');
  });
});

describe('readCsv separator', () => {
  it.each([
    [',', 'Name,Type\nFood,expenses\nVat,taxes\n'],
    [';', 'Name;Type\nFood;expenses\nVat;taxes\n'],
    ['\t', 'Name\tType\nFood\texpenses\nVat\ttaxes\n'],
    ['|', 'Name|Type\nFood|expenses\nVat|taxes\n'],
  ])('detects %j: it splits the header and the first rows into the same number of cells', (separator, text) => {
    const { rows, settings } = readCsv(utf8(text));

    expect(settings.separator).toBe(separator);
    expect(rows).toEqual([
      ['Name', 'Type'],
      ['Food', 'expenses'],
      ['Vat', 'taxes'],
    ]);
  });

  it('prefers the separator that splits the rows like the header to one that splits only some of them', () => {
    const { settings } = readCsv(utf8('Name;Note\nFood, drinks;a\nRent;b, c, d\nTaxes;e\n'));

    expect(settings.separator).toBe(';');
  });

  it('gives a tie of separators that each split every row in two to the comma, then the semicolon, tab, and pipe, and a file of one column the comma', () => {
    expect(readCsv(utf8('a,b;c\n1,2;3\n')).settings.separator).toBe(',');
    expect(readCsv(utf8('a;b\tc|d\n1;2\t3|4\n')).settings.separator).toBe(';');
    expect(readCsv(utf8('a\tb|c\n1\t2|3\n')).settings.separator).toBe('\t');
    expect(readCsv(utf8('Name\nFood\n')).settings.separator).toBe(',');
  });
});

describe('readCsv settings', () => {
  it('reads with the passed settings as they are, detecting only the ones left out', () => {
    const bytes = cp1251OfAsciiAndCyrillic('Name;Type\nОренда;expenses\n');

    expect(readCsv(bytes, { separator: ',', encoding: 'windows-1252' })).toEqual({
      rows: [['Name;Type'], ['Îðåíäà;expenses']],
      settings: { separator: ',', encoding: 'windows-1252', headerRow: 1 },
      lead: [['Name;Type'], ['Îðåíäà;expenses']],
    });
    expect(readCsv(bytes, { separator: ',' }).settings).toMatchObject({ separator: ',', encoding: 'windows-1251' });
    expect(readCsv(bytes, { encoding: 'windows-1252' }).settings).toMatchObject({
      separator: ';',
      encoding: 'windows-1252',
    });
  });
});

describe('readCsv headers', () => {
  it('trims the headers, names an empty one Column {N}, and numbers repeats ignoring case: Name (2), Name (3)', () => {
    const { rows } = readCsv(utf8(' Name ,,name,Type,NAME,\nFood,a,b,expenses,c,d\n'));

    expect(rows).toEqual([
      ['Name', 'Column 2', 'name (2)', 'Type', 'NAME (3)', 'Column 6'],
      ['Food', 'a', 'b', 'expenses', 'c', 'd'],
    ]);
  });

  it('numbers a repeat past a name the file already has: Name, Name (2), Name gives Name (3)', () => {
    const { rows } = readCsv(utf8('Name,Name (2),name,Column 4,\na,b,c,d,e\n'));

    expect(rows[0]).toEqual(['Name', 'Name (2)', 'name (3)', 'Column 4', 'Column 5']);
  });
});

describe('readCsv byte order mark', () => {
  it.each(['windows-1251', 'windows-1250', 'windows-1252'] as const)(
    'leaves the UTF-8 byte order mark out of the first header when read as %s',
    (encoding) => {
      const { rows } = readCsv(utf8('﻿Color,Name\n#2563eb,Food\n'), { encoding });

      expect(rows[0]).toEqual(['Color', 'Name']);
    },
  );
});

const statementWithThreeSummaryRows = [
  'Account statement',
  'Owner,Olena',
  'Period,2026-01-01 to 2026-01-31',
  'Date,Amount,Kind',
  '2026-01-01,-125.50,Card',
  '2026-01-02,300,Transfer',
].join('\n');

describe('readCsv header row', () => {
  it('reads a file with summary rows above the table from its header row, and gives the top rows of the file', () => {
    const { rows, settings, lead } = readCsv(utf8(statementWithThreeSummaryRows));

    expect(settings.headerRow).toBe(4);
    expect(rows).toEqual([
      ['Date', 'Amount', 'Kind'],
      ['2026-01-01', '-125.50', 'Card'],
      ['2026-01-02', '300', 'Transfer'],
    ]);
    expect(lead).toEqual(statementWithThreeSummaryRows.split('\n').map((line) => line.split(',')));
  });

  it('reads from a passed header row as it is, without detection; one beyond the file reads no rows', () => {
    const second = readCsv(utf8(statementWithThreeSummaryRows), { headerRow: 2 });
    expect(second.settings.headerRow).toBe(2);
    expect(second.rows.slice(0, 2)).toEqual([
      ['Owner', 'Olena'],
      ['Period', '2026-01-01 to 2026-01-31'],
    ]);
    expect(second.lead).toHaveLength(6);

    expect(readCsv(utf8(statementWithThreeSummaryRows), { headerRow: 9 }).rows).toEqual([]);
  });

  it('the header row is the first of the top 50 rows with as many cells as most rows of the file; row 1 when none has', () => {
    const table = (rows: number) => Array.from({ length: rows }, (_, i) => `d${i},1,x`);
    const summary = (rows: number) => Array.from({ length: rows }, (_, i) => `Note ${i}`);

    expect(readCsv(utf8([...summary(49), 'Date,Amount,Kind', ...table(60)].join('\n'))).settings.headerRow).toBe(50);
    expect(readCsv(utf8([...summary(50), 'Date,Amount,Kind', ...table(60)].join('\n'))).settings.headerRow).toBe(1);
    const summaryAsWideAsTheTable = 'A,B,C';
    expect(
      readCsv(utf8([summaryAsWideAsTheTable, 'Date,Amount,Kind', ...table(3)].join('\n'))).settings.headerRow,
      'the first row as wide as the table heads it',
    ).toBe(1);
  });

  it('of two numbers of cells as common, the larger one is the table', () => {
    const { settings } = readCsv(utf8('Owner\nPeriod\nDate,Amount\n2026-01-01,5\n'), { separator: ',' });

    expect(settings.headerRow).toBe(3);
  });

  it('skips summary rows padded with empty cells: the header has more than half of its cells filled', () => {
    const padded = ['Client: Test,,,', 'Period: 2026,,,', ',,,', 'Date,Amount,Kind,Note', '2026-01-01,5,Card,x'];
    const table = Array.from({ length: 5 }, (_, i) => `2026-01-0${i + 2},${i},Card,x`);

    expect(readCsv(utf8([...padded, ...table].join('\n'))).settings.headerRow).toBe(4);
  });

  it('finds the header of a table whose last column is mostly empty', () => {
    const summary = ['Owner', 'Period'];
    const table = Array.from({ length: 5 }, (_, i) => `2026-01-0${i + 1},${i},`);

    expect(readCsv(utf8([...summary, 'Date,Amount,Note', ...table].join('\n'))).settings.headerRow).toBe(3);
  });

  it('gives 50 top rows at most', () => {
    const lines = Array.from({ length: 60 }, (_, i) => `d${i},1`);

    expect(readCsv(utf8(`Date,Amount\n${lines.join('\n')}`)).lead).toHaveLength(50);
  });

  it('detects the separator below summary rows that another separator splits', () => {
    const file = [
      'Statement, January, 2026',
      'Owner, Olena, Palii',
      'Date;Amount;Kind',
      '2026-01-01;-5;Card',
      '2026-01-02;7;Fee',
    ];

    const { rows, settings } = readCsv(utf8(file.join('\n')));

    expect(settings).toMatchObject({ separator: ';', headerRow: 3 });
    expect(rows[0]).toEqual(['Date', 'Amount', 'Kind']);
  });
});
