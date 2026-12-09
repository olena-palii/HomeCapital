import { describe, it, expect } from 'vitest';
import { checkSetup } from './helpers';

describe('BalanceCheckService.export', () => {
  it('export gives every row of the list without paging, with the columns of the table under their headers', () => {
    const { checks, wallet, account, transaction, written } = checkSetup();
    const savings = account({ name: 'Savings', account_number: '4711223344' });
    transaction(savings.id, '2025-03-01', 1234.5);
    written(savings.id, '2025-03-01', 1200);
    transaction(wallet.id, '2025-03-04', -5);
    expect(checks.export({ page: 2, size: 1, sortBy: 'balance', sortOrder: 'desc' })).toEqual([
      [
        'Institution',
        'Account Name',
        'Account Number',
        'Currency',
        'Balance',
        'Last transaction',
        'Written',
        'Written on',
        'On that day',
        'Difference',
        'Coverage',
      ],
      [
        'Monobank',
        'Savings',
        '4711223344',
        'EUR',
        '1234.50',
        '2025-03-01',
        '1200.00',
        '2025-03-01',
        '1234.50',
        '34.50',
        expect.any(String),
      ],
      ['Cash', 'Wallet', '', 'EUR', '-5.00', '2025-03-04', '', '', '', '', expect.any(String)],
    ]);
  });
});
