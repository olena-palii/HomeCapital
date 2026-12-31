import fs from 'node:fs';
import path from 'node:path';
import { applyFormat, fittingFormats, readCsv, stepCounts } from '@csv';
import type { StepRows, StoredFormat } from '@csv';
import type { AccountChoice, Result, StatementImportOptions, StatementStep } from '@services';

export type StatementFileInput = { file_path?: string; file_text?: string; file_name?: string };

export type StatementFile = { bytes: Uint8Array; name: string };

export type ReadStatement = {
  file: StatementFile;
  format: StoredFormat;
  fitting: string[];
  rows: string[][];
  steps: StepRows[];
  counts: { rows: number; overlap: number }[];
  untaken: string[][];
};

export type ImportChoices = { account_id?: number; period_from?: string; period_to?: string; time_zone?: string };

const KEYS = { amount: 'original_amount', currency: 'original_currency' };

const INSTITUTION = 'institution_id';

const UTC = 'UTC';

const fail = (message: string): Result<never> => ({ ok: false, issues: [{ message }] });

export function statementFile(input: StatementFileInput): Result<StatementFile> {
  const given = [input.file_path, input.file_text].filter((each) => each !== undefined);
  if (given.length !== 1) return fail('Give the statement as file_path or as file_text, one of them');
  if (input.file_path !== undefined) {
    try {
      return {
        ok: true,
        data: {
          bytes: new Uint8Array(fs.readFileSync(input.file_path)),
          name: input.file_name ?? path.basename(input.file_path),
        },
      };
    } catch {
      return fail(`The file ${input.file_path} could not be read`);
    }
  }
  return {
    ok: true,
    data: { bytes: new TextEncoder().encode(input.file_text), name: input.file_name ?? 'statement.csv' },
  };
}

export function readStatement(
  file: StatementFile,
  formats: StoredFormat[],
  formatName?: string,
): Result<ReadStatement> {
  const first = readCsv(file.bytes);
  if (first.rows.length === 0) return fail('The file is empty');
  const fitting = fittingFormats(first.lead, formats);
  const named = formatName?.trim().toLowerCase();
  const chosen =
    named === undefined ? fitting[0] : fitting.find(({ format }) => format.name.trim().toLowerCase() === named);
  if (!chosen) {
    if (named !== undefined && !formats.some((format) => format.name.trim().toLowerCase() === named))
      return fail(`No statement format is named "${formatName}"`);
    const header = first.rows[0].join(', ');
    return fail(
      named === undefined
        ? `No statement format fits this file. Its header: ${header}`
        : `The format "${formatName}" does not fit this file. Its header: ${header}`,
    );
  }
  const { separator, encoding } = first.settings;
  const { rows } = readCsv(file.bytes, { separator, encoding, headerRow: chosen.headerRow });
  const read = applyFormat(rows, chosen.format, KEYS);
  return {
    ok: true,
    data: {
      file,
      format: chosen.format,
      fitting: fitting.map(({ format }) => format.name),
      rows,
      steps: read.steps.map(withoutInstitution),
      counts: stepCounts(rows, chosen.format, KEYS),
      untaken: read.untaken,
    },
  };
}

function withoutInstitution(step: StepRows): StepRows {
  const [header = []] = step.rows;
  const keep = header.map((name) => step.columns[name] !== INSTITUTION);
  return {
    ...step,
    rows: step.rows.map((row) => row.filter((_, index) => keep[index])),
    columns: Object.fromEntries(Object.entries(step.columns).filter(([, key]) => key !== INSTITUTION)),
  };
}

export const withoutTransactions = (read: ReadStatement): boolean => read.steps.every(({ rows }) => rows.length <= 1);

export function accountOf(read: ReadStatement, accounts: AccountChoice[]): AccountChoice | undefined {
  const { format } = read;
  const own = accounts.filter((account) => account.institution_id === format.institution_id);
  if (format.account !== undefined) return own.find(({ id }) => String(id) === format.account);
  const ofSteps = own.filter(({ id }) => format.steps.some((step) => step.fixed.account_id === String(id)));
  return ofSteps.length === 1 ? ofSteps[0] : undefined;
}

export function importArguments(
  read: ReadStatement,
  period: { from?: string; to?: string },
  choices: ImportChoices,
): [StatementStep[], StatementImportOptions] {
  const { format } = read;
  const ofFormat = format.account === undefined ? undefined : Number(format.account);
  const account = choices.account_id ?? ofFormat;
  const card =
    ofFormat === undefined || account !== ofFormat || format.card === undefined ? undefined : Number(format.card);
  return [
    read.steps,
    {
      institution_id: format.institution_id,
      ...(account === undefined ? {} : { account_id: account }),
      ...(card === undefined ? {} : { card_id: card }),
      file_name: read.file.name,
      period: { from: choices.period_from ?? period.from, to: choices.period_to ?? period.to },
      format_id: format.id,
      time_zone: choices.time_zone ?? format.time_zone ?? UTC,
      row_order: format.row_order ?? 'auto',
      file_rows: read.rows,
    },
  ];
}
