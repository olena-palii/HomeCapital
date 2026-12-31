import { describe, expect, it } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, newServices } from '../statement-formats/helpers';

const HEADER = ['Date', 'Reference', 'Amount', 'Currency', 'Price', 'Fee'];

const COLUMNS = {
  Date: 'date',
  Reference: 'bank_reference',
  Amount: 'original_amount',
  Currency: 'original_currency',
  Price: 'bank_price',
  Fee: 'bank_commission_amount',
};

function importer() {
  const services = newServices();
  const institution = unwrap(services.institutions.create({ name: 'Eastbroker', kind: 'broker', code: 'EB' }));
  const account = addAccount(services, { institution_id: institution.id, name: 'Trading' });
  const add = (...rows: string[][]) =>
    unwrap(
      services.transactions.importStatement([{ name: 'Cash', rows: [HEADER, ...rows], columns: COLUMNS }], {
        institution_id: institution.id,
        account_id: account.id,
        file_name: 'activity.csv',
      }),
    );
  const stored = () => services.transactions.list({ size: 100, sortBy: 'id', sortOrder: 'asc' }).items;
  return { add, stored };
}

describe('a statement with numbers in scientific notation', () => {
  it('a tiny amount is stored as it is, and the same file imported again has it as a duplicate', () => {
    const { add, stored } = importer();
    const rows = [
      ['2026-03-02', 'A1', '-4.2E-7', 'USD', '', ''],
      ['2026-03-03', 'A2', '1.2e+5', 'USD', '', ''],
    ];
    expect(add(...rows)).toMatchObject({ imported: 2, failed: 0 });
    expect(stored().map((each) => each.original_amount)).toEqual([-4.2e-7, 120000]);
    expect(add(...rows)).toMatchObject({ imported: 0, duplicates: 2, failed: 0 });
  });

  it('a tiny amount is the same as the one written in full', () => {
    const { add } = importer();
    add(['2026-03-02', 'A1', '-4.2E-7', 'USD', '', '']);
    expect(add(['2026-03-02', 'A1', '-0.00000042', 'USD', '', ''])).toMatchObject({ imported: 0, duplicates: 1 });
  });

  it('text that only looks like such a number stays text', () => {
    const { add, stored } = importer();
    add(['2026-03-02', '12E4', '5.0', 'USD', '', '']);
    expect(stored()[0].bank_reference).toBe('12E4');
  });

  it('one such cell does not change how the other numbers of the file are read', () => {
    const { add, stored } = importer();
    add(['2026-03-02', 'A1', '1,23', 'USD', '', ''], ['2026-03-03', 'A2', '-4,2E-7', 'USD', '', '']);
    expect(stored().map((each) => each.original_amount)).toEqual([1.23, -4.2e-7]);
  });

  it('a price and a commission are read too, with or without a currency next to the commission', () => {
    const { add, stored } = importer();
    add(
      ['2026-03-02', 'A1', '5.0', 'USD', '2.5E-6', '4.2E-7'],
      ['2026-03-03', 'A2', '5.0', 'USD', '', '1.5E-3 USD'],
      ['2026-03-04', 'A3', '5.0', 'USD', '', 'USD 1.5E-3'],
    );
    expect(stored().map((each) => [each.bank_price, each.bank_commission_amount])).toEqual([
      [2.5e-6, 4.2e-7],
      [null, 0.0015],
      [null, 0.0015],
    ]);
  });
});
