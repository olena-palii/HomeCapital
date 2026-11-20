export type Separator = ',' | ';' | '\t' | '|';
export type Encoding = 'utf-8' | 'windows-1251' | 'windows-1250' | 'windows-1252';
/** How a CSV file is read: the character between cells and the encoding of its bytes. */
export type CsvSettings = { separator: Separator; encoding: Encoding };
