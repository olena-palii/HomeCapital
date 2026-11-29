import { describe, it, expect } from 'vitest';
import { accountsSetup, unwrap } from './helpers';

const NO_ACCOUNT = {
  ok: false,
  issues: [{ field: 'account_id', message: 'External record cannot have an account' }],
};

describe('External', () => {
  it('a tax is added as External and lists it with no columns of an account; one that does not say so is not', () => {
    const { services, add } = accountsSetup();
    const external = add.taxes({ external: true });
    const plain = add.taxes();
    const byId = new Map(services.taxes.list().items.map((row) => [row.id, row]));
    expect(byId.get(external.id)).toMatchObject({ external: true, account_id: null });
    expect(byId.get(external.id)?.account_name).toBeUndefined();
    expect(byId.get(plain.id)).toMatchObject({ external: false, account_id: null });
  });

  it('an External tax takes no account, added or changed, unless the same update ends External', () => {
    const { services, add, account } = accountsSetup();
    const card = account();
    expect(
      services.taxes.create({
        date: '2026-03-10',
        original_amount: 100,
        original_currency: 'EUR',
        external: true,
        account_id: card.id,
      }),
    ).toEqual(NO_ACCOUNT);
    const external = add.taxes({ external: true });
    expect(services.taxes.update(external.id, { account_id: card.id })).toEqual(NO_ACCOUNT);
    expect(unwrap(services.taxes.update(external.id, { account_id: card.id, external: false }))).toMatchObject({
      account_id: card.id,
      external: false,
    });
    const onAccount = add.taxes({ account_id: card.id });
    expect(services.taxes.update(onAccount.id, { external: true })).toEqual(NO_ACCOUNT);
  });

  it('batchUpdate sets External, and takes an account for External records only with external false', () => {
    const { services, add, account } = accountsSetup();
    const card = account();
    const [first, second] = [add.taxes(), add.taxes()];
    const ids = [first.id, second.id];
    expect(unwrap(services.taxes.batchUpdate(ids, { external: true }))).toMatchObject({ updated: 2 });
    expect(services.taxes.get(first.id)).toMatchObject({ external: true, account_id: null });
    expect(services.taxes.batchUpdate(ids, { account_id: card.id })).toMatchObject(NO_ACCOUNT);
    expect(services.taxes.get(first.id)).toMatchObject({ external: true, account_id: null });
    expect(unwrap(services.taxes.batchUpdate(ids, { account_id: card.id, external: false }))).toMatchObject({
      updated: 2,
    });
    expect(services.taxes.get(second.id)).toMatchObject({ external: false, account_id: card.id });
  });

  it('the account filter tells External from Unknown, and an account, its type, and its institution leave both out', () => {
    const { services, add, account, bank } = accountsSetup();
    const card = account({ type: 'card' });
    const [external, unknown, onCard] = [
      add.taxes({ external: true }),
      add.taxes(),
      add.taxes({ account_id: card.id }),
    ];
    const found = (filter: object) =>
      services.taxes
        .list(filter)
        .items.map((row) => row.id)
        .sort();
    expect(found({ account_id: ['external'] })).toEqual([external.id]);
    expect(found({ account_id: [null] })).toEqual([unknown.id]);
    expect(found({ account_id: [null, 'external'] })).toEqual([external.id, unknown.id]);
    expect(found({ account_id: ['external', card.id] })).toEqual([external.id, onCard.id]);
    expect(found({ account_id: [card.id] })).toEqual([onCard.id]);
    expect(found({ account_type: ['card'] })).toEqual([onCard.id]);
    expect(found({ institution_id: [bank.id] })).toEqual([onCard.id]);
  });

  it('sorting by account orders Unknown, External, then the accounts; one account keeps the default order', () => {
    const { services, add, account } = accountsSetup();
    const card = account();
    const older = add.taxes({ account_id: card.id, date: '2026-03-01', withheld: true });
    const newer = add.taxes({ account_id: card.id, date: '2026-03-05' });
    const external = add.taxes({ external: true });
    const unknown = add.taxes();
    const sorted = (sortOrder: 'asc' | 'desc') =>
      services.taxes.list({ sortBy: 'account_id', sortOrder }).items.map((row) => row.id);
    expect(sorted('asc')).toEqual([unknown.id, external.id, newer.id, older.id]);
    expect(sorted('desc')).toEqual([newer.id, older.id, external.id, unknown.id]);
  });

  it('batchValues gives External for External records, not External for the others, and no value for both', () => {
    const { services, add } = accountsSetup();
    const [external, another, unknown] = [add.taxes({ external: true }), add.taxes({ external: true }), add.taxes()];
    expect(unwrap(services.taxes.batchValues([external.id, another.id]))).toMatchObject({
      account_id: null,
      external: true,
    });
    expect(unwrap(services.taxes.batchValues([unknown.id]))).toMatchObject({ account_id: null, external: false });
    expect(unwrap(services.taxes.batchValues([external.id, unknown.id]))).toMatchObject({
      account_id: null,
      external: null,
    });
  });

  it('a commission is External too: it takes no account and the filter finds it', () => {
    const { services, add, account } = accountsSetup();
    const card = account();
    const external = add.commissions({ external: true });
    const unknown = add.commissions();
    expect(services.commissions.update(external.id, { account_id: card.id })).toEqual(NO_ACCOUNT);
    expect(services.commissions.list({ account_id: ['external'] }).items.map((row) => row.id)).toEqual([external.id]);
    expect(services.commissions.list({ account_id: [null] }).items.map((row) => row.id)).toEqual([unknown.id]);
    expect(unwrap(services.commissions.batchUpdate([unknown.id], { external: true }))).toMatchObject({ updated: 1 });
  });

  it('an export writes External as Yes or No with empty account columns, and is imported back as is', () => {
    const { services, add } = accountsSetup();
    const header = ['date', 'institution', 'account_type', 'account', 'last_four', 'external', 'original_amount'];
    add.taxes({ external: true, original_amount: 7 });
    add.taxes({ original_amount: 9, withheld: false });
    const columns = [...header, 'original_currency'];
    const file = unwrap(services.taxes.export({ sortBy: 'id', sortOrder: 'asc' }, columns as never[]));
    expect(file).toEqual([
      columns,
      ['2026-03-10', '', '', '', '', 'Yes', '7', 'EUR'],
      ['2026-03-10', '', '', '', '', 'No', '9', 'EUR'],
    ]);
    unwrap(services.taxes.batchDelete({}));
    const blank = ['2026-03-10', '', '', '', '', '', '11', 'EUR'];
    expect(services.taxes.import([...file, blank])).toMatchObject({ imported: 3, failed: 0 });
    expect(
      services.taxes.import([
        ['date', 'original_amount', 'original_currency'],
        ['2026-03-10', '13', 'EUR'],
      ]).imported,
    ).toBe(1);
    const listed = services.taxes.list({ sortBy: 'original_amount', sortOrder: 'asc' }).items;
    expect(listed.map((row) => [row.original_amount, row.external])).toEqual([
      [7, true],
      [9, false],
      [11, false],
      [13, false],
    ]);
  });

  it('an import row that is External and names an account fails', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Gold' });
    const result = services.taxes.import([
      ['date', 'account', 'external', 'original_amount', 'original_currency'],
      ['2026-03-10', 'Gold', 'yes', '1', 'EUR'],
      ['2026-03-10', 'Gold', 'no', '2', 'EUR'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 1 });
    expect(result.failedRows[1][result.failedRows[1].length - 1]).toBe('External record cannot have an account');
  });

  it('the External filter of a table without External records finds none of them', () => {
    const { services, expense, account } = accountsSetup();
    const card = account();
    const onCard = expense({ account_id: card.id });
    const unknown = expense();
    const found = (filter: object) =>
      services.expenses
        .list(filter)
        .items.map((row) => row.id)
        .sort();
    expect(found({ account_id: ['external'] })).toEqual([]);
    expect(found({ account_id: ['external', card.id] })).toEqual([onCard.id]);
    expect(found({ account_id: ['external', null] })).toEqual([unknown.id]);
  });
});
