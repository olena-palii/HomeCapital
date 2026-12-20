export type Separator = ',' | ';' | '\t' | '|';
export type Encoding = 'utf-8' | 'windows-1251' | 'windows-1250' | 'windows-1252';
type RowNumberFromOne = number;

export type CsvSettings = { separator: Separator; encoding: Encoding; headerRow: RowNumberFromOne };
