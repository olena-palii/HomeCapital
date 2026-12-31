import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { StatementFormat } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from '../statement-formats/helpers';
import { importArguments, readStatement, statementFile } from '../../../electron/mcp/statement-file';

const SAMPLES = path.resolve('tests/fixtures/statements');

const step = (columns: Record<string, string>): StatementFormat['steps'][number] => ({
  name: 'Cards',
  filters: [],
  columns,
  fixed: {},
  sign: 'as-is',
});

function setup() {
  const services = newServices();
  const north = addBank(services, 'Northbank');
  const current = addAccount(services, {
    institution_id: north.id,
    name: 'Current',
    account_number: '26201111',
    currency: 'EUR',
  });
  const english = {
    institution_id: north.id,
    account: String(current.id),
    header: ['Date', 'Description', 'Amount'],
    steps: [step({ Date: 'date', Description: 'bank_description', Amount: 'original_amount' })],
  };
  const ukrainian = {
    institution_id: north.id,
    account: String(current.id),
    header: ['Дата', 'Опис', 'Сума'],
    steps: [step({ Дата: 'date', Опис: 'bank_description', Сума: 'original_amount' })],
  };
  return { services, north, current, english, ukrainian };
}

const sample = (name: string) => path.join(SAMPLES, name);

describe('readStatement', () => {
  it('reads the file by the most recently used format that fits when none is named', () => {
    const { services, english } = setup();
    const older = unwrap(services.statementFormats.create({ ...english, name: 'Older' }));
    const newer = unwrap(services.statementFormats.create({ ...english, name: 'Newer' }));
    services.statementFormats.markUsed(older.id);
    const file = unwrap(statementFile({ file_path: sample('rows-above-header.csv') }));

    const read = unwrap(readStatement(file, services.statementFormats.all()));

    expect(read.format.name).toBe('Older');
    expect(read.fitting).toEqual(['Older', 'Newer']);
    expect(read.rows[0]).toEqual(['Date', 'Description', 'Amount']);
    expect(read.steps.map((each) => each.positions)).toEqual([[1, 2]]);
    void newer;
  });

  it('reads the file by the named format', () => {
    const { services, english } = setup();
    unwrap(services.statementFormats.create({ ...english, name: 'First' }));
    unwrap(services.statementFormats.create({ ...english, name: 'Second' }));
    const file = unwrap(statementFile({ file_path: sample('rows-above-header.csv') }));

    expect(unwrap(readStatement(file, services.statementFormats.all(), 'second')).format.name).toBe('Second');
  });

  it('a file in windows-1251 by path reads the same as its text', () => {
    const { services, ukrainian } = setup();
    unwrap(services.statementFormats.create({ ...ukrainian, name: 'Ukrainian' }));
    const formats = services.statementFormats.all();
    const text = new TextDecoder('windows-1251').decode(readFileSync(sample('encoding-and-separator.csv')));

    const byPath = unwrap(
      readStatement(unwrap(statementFile({ file_path: sample('encoding-and-separator.csv') })), formats),
    );
    const byText = unwrap(readStatement(unwrap(statementFile({ file_text: text })), formats));

    expect(byPath.steps).toEqual(byText.steps);
    expect(byPath.rows[1]).toEqual(['02.03.2026', 'Кава', '-45,50']);
  });

  it('a file no format fits answers that no format fits, with its header', () => {
    const { services } = setup();
    const file = unwrap(statementFile({ file_text: 'When,What,How much\n2026-03-01,Tea,-2\n' }));

    expect(readStatement(file, services.statementFormats.all())).toEqual({
      ok: false,
      issues: [{ message: 'No statement format fits this file. Its header: When, What, How much' }],
    });
  });

  it('an empty file answers that it is empty', () => {
    const { services } = setup();

    expect(readStatement(unwrap(statementFile({ file_text: '' })), services.statementFormats.all())).toEqual({
      ok: false,
      issues: [{ message: 'The file is empty' }],
    });
  });

  it('a named format that does not exist or does not fit answers which', () => {
    const { services, ukrainian } = setup();
    unwrap(services.statementFormats.create({ ...ukrainian, name: 'Ukrainian' }));
    const file = unwrap(statementFile({ file_text: 'When,What,How much\n2026-03-01,Tea,-2\n' }));
    const formats = services.statementFormats.all();

    expect(readStatement(file, formats, 'Missing')).toEqual({
      ok: false,
      issues: [{ message: 'No statement format is named "Missing"' }],
    });
    expect(readStatement(file, formats, 'Ukrainian')).toEqual({
      ok: false,
      issues: [{ message: 'The format "Ukrainian" does not fit this file. Its header: When, What, How much' }],
    });
  });
});

describe('statementFile', () => {
  it('answers an error for both or neither of file_path and file_text', () => {
    const error = { ok: false, issues: [{ message: 'Give the statement as file_path or as file_text, one of them' }] };

    expect(statementFile({})).toEqual(error);
    expect(statementFile({ file_path: '/a.csv', file_text: 'a' })).toEqual(error);
  });

  it('answers an error for a path that cannot be read', () => {
    expect(statementFile({ file_path: '/no/such/file.csv' })).toEqual({
      ok: false,
      issues: [{ message: 'The file /no/such/file.csv could not be read' }],
    });
  });
});

describe('importArguments', () => {
  it('gives the import what the wizard gives it, and the statement imports as the wizard imports it', () => {
    const { services, english, current } = setup();
    const stored = unwrap(services.statementFormats.create({ ...english, name: 'English', time_zone: 'Europe/Kyiv' }));
    const read = unwrap(
      readStatement(
        unwrap(statementFile({ file_path: sample('rows-above-header.csv') })),
        services.statementFormats.all(),
      ),
    );

    const [steps, options] = importArguments(
      read,
      { from: '2026-03-05', to: '2026-03-07' },
      { period_to: '2026-03-31' },
    );
    const imported = unwrap(services.transactions.importStatement(steps, options));

    expect(options).toMatchObject({
      institution_id: english.institution_id,
      account_id: current.id,
      file_name: 'rows-above-header.csv',
      period: { from: '2026-03-05', to: '2026-03-31' },
      format_id: stored.id,
      time_zone: 'Europe/Kyiv',
      row_order: 'auto',
    });
    expect(imported).toMatchObject({ imported: 2, failedRows: [] });
  });
});
