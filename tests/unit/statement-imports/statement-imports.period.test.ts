import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { HEADER, importInto, row, setup } from '../transactions/helpers';
import type { Services } from '../transactions/helpers';

const HEADER_NAMING_ACCOUNT_BY_NUMBER = [
  'date',
  'account_number',
  'original_amount',
  'original_currency',
  'bank_transaction_id',
];

function periodsOf(services: Services, importId: number) {
  return services.statementImports
    .get(importId)
    ?.statements.map(({ period_from, period_to }) => [period_from, period_to]);
}

function importOneRowOfBlackForMarch(
  services: Services,
  ids: { mono: number; black: number },
  values: Partial<Record<string, string>> = {},
) {
  const importId = importInto(services, ids.mono, ids.black, [HEADER, row(values)], {
    period: { from: '2026-03-01', to: '2026-03-31' },
  }).statement_import_id as number;
  const [statement] = services.statementImports.get(importId)?.statements ?? [];
  return { importId, statementId: statement.id };
}

describe('StatementImportService.updatePeriod', () => {
  it('widens and narrows the period of a statement', () => {
    const { services, mono, black } = setup();
    const { importId, statementId } = importOneRowOfBlackForMarch(services, { mono: mono.id, black: black.id });
    unwrap(services.statementImports.updatePeriod(statementId, { from: '2026-02-01', to: '2026-04-30' }));
    expect(periodsOf(services, importId)).toEqual([['2026-02-01', '2026-04-30']]);
    const narrowed = unwrap(
      services.statementImports.updatePeriod(statementId, { from: '2026-03-10', to: '2026-03-10' }),
    );
    expect(narrowed.statements.map(({ period_from, period_to }) => [period_from, period_to])).toEqual([
      ['2026-03-10', '2026-03-10'],
    ]);
  });

  it('rejects a period that leaves out a transaction the statement created', () => {
    const { services, mono, black } = setup();
    const { importId, statementId } = importOneRowOfBlackForMarch(services, { mono: mono.id, black: black.id });
    const result = services.statementImports.updatePeriod(statementId, { from: '2026-03-11', to: '2026-03-31' });
    expect(result.ok ? 'ok' : result.issues).toEqual([
      { field: 'period', message: 'Period must include every transaction the statement created' },
    ]);
    expect(periodsOf(services, importId)).toEqual([['2026-03-01', '2026-03-31']]);
  });

  it('a transaction the statement only updated or changed does not hold the period', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importOneRowOfBlackForMarch(services, ids, { bank_transaction_id: 'T1' });
    const { statementId } = importOneRowOfBlackForMarch(services, ids, {
      bank_transaction_id: 'T1',
      original_amount: '11',
    });
    unwrap(services.statementImports.updatePeriod(statementId, { from: '2026-03-20', to: '2026-03-31' }));
  });

  it('keeps the period of a bank sync, whose days tell where the next sync starts', () => {
    const { services, mono, black } = setup();
    const importId = importInto(services, mono.id, black.id, [HEADER, row()], {
      fetched: true,
      period: { from: '2026-03-04', to: '2026-03-11' },
    }).statement_import_id as number;
    const [statement] = services.statementImports.get(importId)?.statements ?? [];
    const result = services.statementImports.updatePeriod(statement.id, { from: '2026-03-04', to: '2026-03-31' });
    expect(result.ok ? 'ok' : result.issues).toEqual([
      { field: 'period', message: 'The period of a bank sync cannot be changed' },
    ]);
    expect(periodsOf(services, importId)).toEqual([['2026-03-04', '2026-03-11']]);
  });

  it('rejects a period that ends before it starts', () => {
    const { services, mono, black } = setup();
    const { statementId } = importOneRowOfBlackForMarch(services, { mono: mono.id, black: black.id });
    const result = services.statementImports.updatePeriod(statementId, { from: '2026-03-31', to: '2026-03-01' });
    expect(result.ok ? 'ok' : result.issues).toEqual([
      { field: 'period', message: 'Statement To must not be before Statement From' },
    ]);
  });

  it('the period of the import follows the new period of its statement', () => {
    const { services, mono } = setup();
    const importId = importInto(
      services,
      mono.id,
      undefined,
      [HEADER_NAMING_ACCOUNT_BY_NUMBER, ['2026-03-05', '1234', '1', 'EUR', ''], ['2026-03-06', '5678', '1', 'EUR', '']],
      { period: { from: '2026-03-01', to: '2026-03-31' } },
    ).statement_import_id as number;
    const [first, second] = services.statementImports.get(importId)?.statements ?? [];
    unwrap(services.statementImports.updatePeriod(first.id, { from: '2026-02-15', to: '2026-03-20' }));
    unwrap(services.statementImports.updatePeriod(second.id, { from: '2026-03-02', to: '2026-04-10' }));
    const [listed] = services.statementImports.list().items;
    expect([listed.period_from, listed.period_to]).toEqual(['2026-02-15', '2026-04-10']);
  });
});
