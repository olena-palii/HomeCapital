import { describe, it, expect } from 'vitest';
import { applyFormat } from '../../../src/csv';
import type { StatementFormat } from '../../../src/csv';
import { importSteps, picked, setup } from './helpers';
import type { Services } from './helpers';

const header = ['Date', 'Amount', 'Description', 'ID'];
const coffee = ['2026-03-10', '-10.00', 'Coffee', 'T1'];
const books = ['2026-03-11', '-25.00', 'Books', 'T2'];
const taxi = ['2026-03-40', '-7.50', 'Taxi', 'T3'];

const rowChangingFormat: StatementFormat = {
  name: 'Card',
  institution_id: 1,
  header,
  steps: [
    {
      name: 'Purchases',
      filters: [],
      columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description', ID: 'bank_transaction_id' },
      fixed: { original_currency: 'EUR' },
      sign: 'invert',
    },
  ],
};

const fieldKeysAsThePagePassesThem = { amount: 'original_amount', currency: 'original_currency' };

function importFileAsTheWizardDoes(services: Services, institutionId: number, accountId: number, file: string[][]) {
  const { steps } = applyFormat(file, rowChangingFormat, fieldKeysAsThePagePassesThem);
  return importSteps(services, institutionId, accountId, steps, { file_rows: file });
}

describe('TransactionService.importStatement: the tables of a result', () => {
  it('the failed and the duplicate rows are the rows of the file, and a corrected download imports', () => {
    const { services, mono, black } = setup();
    importFileAsTheWizardDoes(services, mono.id, black.id, [header, coffee]);
    const result = importFileAsTheWizardDoes(services, mono.id, black.id, [header, coffee, books, taxi]);

    expect(result.duplicateRows).toEqual([header, coffee]);
    expect(result.failedRows.map((cells) => cells.slice(0, -1))).toEqual([header, taxi]);
    expect(result.failedRows[0][header.length]).toBe('Error');

    const corrected = result.failedRows.map((cells, index) =>
      index === 0 ? cells : ['2026-03-12', ...cells.slice(1)],
    );
    const again = importFileAsTheWizardDoes(services, mono.id, black.id, corrected);
    expect([again.imported, again.failed]).toEqual([1, 0]);
    expect(importFileAsTheWizardDoes(services, mono.id, black.id, result.duplicateRows).duplicates).toBe(1);
    expect(picked(services, ['original_amount', 'original_currency', 'bank_description'])).toEqual([
      { original_amount: 10, original_currency: 'EUR', bank_description: 'Coffee' },
      { original_amount: 25, original_currency: 'EUR', bank_description: 'Books' },
      { original_amount: 7.5, original_currency: 'EUR', bank_description: 'Taxi' },
    ]);
  });

  it('the changed rows are the rows of the file', () => {
    const { services, mono, black } = setup();
    importFileAsTheWizardDoes(services, mono.id, black.id, [header, coffee]);
    const dearer = ['2026-03-10', '-11.00', 'Coffee', 'T1'];
    const result = importFileAsTheWizardDoes(services, mono.id, black.id, [header, dearer]);
    expect(result.changed).toBe(1);
    expect(result.changedRows).toEqual([header, dearer]);
  });

  it('a row two steps fail is in the table once, with each reason once', () => {
    const { services, mono, black } = setup();
    const twice = {
      ...rowChangingFormat,
      steps: [rowChangingFormat.steps[0], { ...rowChangingFormat.steps[0], name: 'Again' }],
    };
    const file = [header, books, taxi];
    const { steps } = applyFormat(file, twice, fieldKeysAsThePagePassesThem);
    const result = importSteps(services, mono.id, black.id, steps, { file_rows: file });
    expect(result.failed).toBe(2);
    expect(result.failedRows.map((cells) => cells.slice(0, -1))).toEqual([header, taxi]);
    expect(result.failedRows[1][header.length]).not.toContain(';');
  });

  it('a row two steps fail for different reasons is in the table once, with both reasons', () => {
    const { services, mono, black } = setup();
    const { Date: _date, ...withoutDate } = rowChangingFormat.steps[0].columns;
    void _date;
    const undated = { ...rowChangingFormat.steps[0], name: 'Undated', columns: withoutDate };
    const file = [header, taxi];
    const { steps } = applyFormat(
      file,
      { ...rowChangingFormat, steps: [rowChangingFormat.steps[0], undated] },
      fieldKeysAsThePagePassesThem,
    );
    const result = importSteps(services, mono.id, black.id, steps, { file_rows: file });
    const first = importSteps(services, mono.id, black.id, steps.slice(0, 1), { file_rows: file });
    const second = importSteps(services, mono.id, black.id, steps.slice(1), { file_rows: file });
    const reasons = [first.failedRows[1][header.length], second.failedRows[1][header.length]];
    expect(reasons[0]).not.toBe(reasons[1]);
    expect(result.failedRows).toEqual([
      [...header, 'Error'],
      [...taxi, reasons.join('; ')],
    ]);
  });

  it('the failed rows of several steps are in file order, not in the order of the steps', () => {
    const { services, mono, black } = setup();
    const tea = ['2026-03-41', '-3.00', 'Tea', 'T0'];
    const only = (name: string, description: string) => ({
      ...rowChangingFormat.steps[0],
      name,
      filters: [{ column: 'Description', condition: 'one-of' as const, values: [description] }],
    });
    const file = [header, tea, books, taxi];
    const { steps } = applyFormat(
      file,
      { ...rowChangingFormat, steps: [only('Taxi', 'Taxi'), only('Tea', 'Tea')] },
      fieldKeysAsThePagePassesThem,
    );
    const result = importSteps(services, mono.id, black.id, steps, { file_rows: file });
    expect(result.failedRows.map((cells) => cells.slice(0, -1))).toEqual([header, tea, taxi]);
  });
});
