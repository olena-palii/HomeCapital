import { describe, it, expect } from 'vitest';
import type { DividendField } from '@services';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend, institutionId } from './helpers';

describe('DividendService.export', () => {
  it('exports a dividend with its broker and stock', () => {
    const services = newDividendServices();
    addDividend(services, { original_amount: 12.5, description: 'Q1' });
    expect(
      unwrap(
        services.dividends.export({ currency: 'EUR' }, [
          'date',
          'broker',
          'stock',
          'amount',
          'description',
        ] as DividendField[]),
      ),
    ).toEqual([
      ['date', 'broker', 'stock', 'amount', 'description'],
      ['2026-03-10', 'IBKR', 'AAPL', '12.5', 'Q1'],
    ]);
  });

  it('writes the account next to the broker, and the file is imported back as is', () => {
    const services = newDividendServices();
    const main = unwrap(
      services.accounts.create({ institution_id: institutionId(services), name: 'Main', last_four: '7788' }),
    );
    addDividend(services, { account_id: main.id });
    addDividend(services, { original_amount: 3 });
    const columns = [
      'date',
      'broker',
      'account_type',
      'account',
      'last_four',
      'stock',
      'original_amount',
      'original_currency',
    ];
    const file = unwrap(services.dividends.export({ sortBy: 'id', sortOrder: 'asc' }, columns as DividendField[]));
    expect(file).toEqual([
      columns,
      ['2026-03-10', 'IBKR', 'Account', 'Main', '7788', 'AAPL', '10', 'EUR'],
      ['2026-03-10', 'IBKR', '', '', '', 'AAPL', '3', 'EUR'],
    ]);
    unwrap(services.dividends.batchDelete({}));
    expect(services.dividends.import(file)).toMatchObject({ imported: 2, failed: 0 });
    expect(services.dividends.list({ sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.account_id)).toEqual([
      main.id,
      null,
    ]);
  });
});
