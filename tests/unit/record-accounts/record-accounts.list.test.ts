import { describe, it, expect } from 'vitest';
import { accountsSetup, unwrap } from './helpers';

/** Expenses on a card of Oschadbank, on an account of Revolut, and on none, with their ids. */
function listSetup() {
  const base = accountsSetup();
  const { services, expense, account } = base;
  const revolut = unwrap(services.institutions.create({ name: 'Revolut', kind: 'bank' }));
  const card = account({ name: 'Zeta', type: 'card', last_four: '4321' });
  const euro = account({ institution_id: revolut.id, name: 'Euro' });
  const onCard = expense({ account_id: card.id, description: 'card' });
  const onEuro = expense({ account_id: euro.id, description: 'euro' });
  const unknown = expense({ description: 'none' });
  const ids = (options: object) =>
    services.expenses
      .list(options)
      .items.map((row) => row.id)
      .sort((a, b) => a - b);
  return { ...base, revolut, card, euro, onCard, onEuro, unknown, ids };
}

describe('listing records by their account', () => {
  it('the account filter limits records to the chosen accounts and null to Unknown; type and institution to theirs', () => {
    const { ids, card, euro, revolut, onCard, onEuro, unknown } = listSetup();
    expect(ids({ account_id: [card.id] })).toEqual([onCard.id]);
    expect(ids({ account_id: [null] })).toEqual([unknown.id]);
    expect(ids({ account_id: [euro.id, null] })).toEqual([onEuro.id, unknown.id]);
    expect(ids({ account_type: ['card'] })).toEqual([onCard.id]);
    expect(ids({ institution_id: [revolut.id] })).toEqual([onEuro.id]);
    expect(ids({ institution_id: [revolut.id], account_type: ['card'] })).toEqual([]);
    expect(ids({})).toEqual([onCard.id, onEuro.id, unknown.id]);
  });

  it('options gives the accounts of every record, each once, whatever the filters', () => {
    const { services, expense, card, euro } = listSetup();
    expense({ account_id: card.id });
    expect(services.expenses.options('account_id').sort()).toEqual([String(card.id), String(euro.id)].sort());
  });

  it('sorting by account orders by institution name, account name, and last four digits, Unknown first', () => {
    const { services, onCard, onEuro, unknown } = listSetup();
    const order = (sortOrder: 'asc' | 'desc') =>
      services.expenses.list({ sortBy: 'account_id', sortOrder }).items.map((row) => row.id);
    expect(order('asc')).toEqual([unknown.id, onCard.id, onEuro.id]);
    expect(order('desc')).toEqual([onEuro.id, onCard.id, unknown.id]);
  });

  it('search finds a record by the name of its institution, the name of its account, and its last four digits', () => {
    const { ids, onCard, onEuro, unknown } = listSetup();
    expect(ids({ search: 'revol' })).toEqual([onEuro.id]);
    expect(ids({ search: 'zet' })).toEqual([onCard.id]);
    expect(ids({ search: '4321' })).toEqual([onCard.id]);
    expect(ids({ search: 'none' })).toEqual([unknown.id]);
  });
});
