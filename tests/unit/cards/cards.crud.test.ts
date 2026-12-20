import { describe, it, expect } from 'vitest';
import { addAccount, addBank, addCard, setup } from './helpers';

describe('CardService', () => {
  it('a card keeps its account, name, currency, last four digits, and status, and is listed with its institution and account', () => {
    const { services, mono, uah, main } = setup();
    const card = addCard(services, { account_id: uah.id, name: ' Black ', currency: 'UAH', status: 'closed' });
    expect(card).toMatchObject({
      account_id: uah.id,
      name: 'Black',
      currency: 'UAH',
      last_four: '0727',
      status: 'closed',
    });
    expect(services.cards.get(card.id)).toMatchObject({ account_id: uah.id, last_four: '0727' });
    expect(addCard(services, { account_id: main.id, name: 'White', last_four: '0411' })).toMatchObject({
      currency: null,
      status: 'active',
    });
    expect(services.cards.list({ sortBy: 'id' }).items[0]).toMatchObject({
      id: card.id,
      institution_id: mono.id,
      institution_name: 'Monobank',
      institution_kind: 'bank',
      account: 'Monobank - UAH UAH UA44••••0005',
    });
  });

  it('a card needs an account, a name, and four digits', () => {
    const { services, main } = setup();
    const issues = (input: Record<string, unknown>) => {
      const result = services.cards.create(input);
      return result.ok ? [] : result.issues.map((issue) => issue.field);
    };
    expect(issues({ name: 'Black', last_four: '0727' })).toEqual(['account_id']);
    expect(issues({ account_id: main.id, last_four: '0727' })).toEqual(['name']);
    expect(issues({ account_id: main.id, name: 'Black' })).toEqual(['last_four']);
    for (const last_four of ['123', '12345', '12a4', '**** 0727'])
      expect(services.cards.create({ account_id: main.id, name: 'Black', last_four })).toEqual({
        ok: false,
        issues: [{ field: 'last_four', message: 'Last four digits must be 4 digits' }],
      });
    expect(issues({ account_id: main.id, name: 'A name of more than twenty', last_four: '0727' })).toEqual(['name']);
    expect(issues({ account_id: 9999, name: 'Black', last_four: '0727' })).toEqual(['account_id']);
  });

  it('a card of an account of Cash is refused', () => {
    const { services, main } = setup();
    const wallet = addAccount(services, { name: 'Wallet' });
    const refused = {
      ok: false,
      issues: [{ field: 'account_id', message: 'Card must belong to an account of a bank, a broker, or an exchange' }],
    };
    expect(services.cards.create({ account_id: wallet.id, name: 'Black', last_four: '0727' })).toEqual(refused);
    const card = addCard(services, { account_id: main.id });
    expect(services.cards.update(card.id, { account_id: wallet.id })).toEqual(refused);
    expect(services.cards.batchUpdate([card.id], { account_id: wallet.id })).toEqual(refused);
    expect(services.cards.get(card.id)?.account_id).toBe(main.id);
  });

  it('a card of an account with a currency has that currency; a card of a multi-currency account has any', () => {
    const { services, uah, main } = setup();
    const refused = {
      ok: false,
      issues: [{ field: 'currency', message: 'Card currency must be UAH, the currency of its account' }],
    };
    expect(services.cards.create({ account_id: uah.id, name: 'Black', last_four: '0727', currency: 'EUR' })).toEqual(
      refused,
    );
    expect(services.cards.create({ account_id: uah.id, name: 'Black', last_four: '0727' })).toEqual(refused);
    const black = addCard(services, { account_id: uah.id, currency: 'uah' });
    expect(black.currency).toBe('UAH');
    expect(services.cards.update(black.id, { currency: 'USD' })).toEqual(refused);
    expect(addCard(services, { account_id: main.id, name: 'Euro', currency: 'EUR' }).currency).toBe('EUR');
    const multi = addCard(services, { account_id: main.id, name: 'Universal', last_four: '4410' });
    expect(multi.currency).toBeNull();
    expect(services.cards.update(multi.id, { account_id: uah.id })).toEqual(refused);
  });

  it('cards of one account with one name differ by their last four digits; cards of one institution may share them', () => {
    const { services, uah, main } = setup();
    const duplicate = { ok: false, issues: [{ message: 'Duplicate entry' }] };
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0411', status: 'closed' });
    expect(services.cards.create({ account_id: uah.id, name: 'black', currency: 'UAH', last_four: '0411' })).toEqual(
      duplicate,
    );
    const reissued = addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0727' });
    expect(services.cards.update(reissued.id, { last_four: '0411' })).toEqual(duplicate);
    const sameDigitsOnAnotherAccount = addCard(services, { account_id: main.id, last_four: '0411' });
    expect(sameDigitsOnAnotherAccount.last_four).toBe('0411');
    const sameDigitsUnderAnotherName = addCard(services, {
      account_id: uah.id,
      name: 'White',
      currency: 'UAH',
      last_four: '0411',
    });
    expect(sameDigitsUnderAnotherName.name).toBe('White');
    expect(services.cards.batchUpdate([reissued.id], { account_id: main.id, currency: 'UAH' })).toMatchObject({
      ok: true,
    });
    const moved = addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0727' });
    expect(services.cards.batchUpdate([moved.id], { account_id: main.id })).toEqual(duplicate);
  });

  it('list searches by name, digits, account, and institution, and filters by institution, account, and status', () => {
    const { services, uah, main } = setup();
    const fio = addBank(services, 'Fio');
    const czk = addAccount(services, { institution_id: fio.id, name: 'Koruna', currency: 'CZK' });
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0411', status: 'closed' });
    addCard(services, { account_id: main.id, name: 'Universal', last_four: '4410' });
    addCard(services, { account_id: czk.id, name: 'Visa', currency: 'CZK', last_four: '7777' });
    const names = (options: Parameters<typeof services.cards.list>[0]) =>
      services.cards
        .list(options)
        .items.map((card) => card.name)
        .sort();
    expect(names({ search: 'univ' })).toEqual(['Universal']);
    expect(names({ search: '041' })).toEqual(['Black']);
    expect(names({ search: 'korun' })).toEqual(['Visa']);
    expect(names({ search: 'MONO' })).toEqual(['Black', 'Universal']);
    expect(names({ institution_id: [fio.id] })).toEqual(['Visa']);
    expect(names({ account_id: [uah.id, czk.id] })).toEqual(['Black', 'Visa']);
    expect(names({ status: ['closed'] })).toEqual(['Black']);
    expect(names({ institution_id: [fio.id], status: ['closed'] })).toEqual([]);
  });

  it('a batch update takes account, currency, and status, with the rule of the currency', () => {
    const { services, uah, main } = setup();
    const black = addCard(services, { account_id: main.id, last_four: '0411' });
    const white = addCard(services, { account_id: main.id, name: 'White', currency: 'EUR' });
    expect(services.cards.describe().batchFields).toEqual(['account_id', 'currency', 'status']);
    expect(services.cards.batchUpdate([black.id, white.id], { account_id: uah.id })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Card currency must be UAH, the currency of its account' }],
    });
    expect(
      services.cards.batchUpdate([black.id, white.id], { account_id: uah.id, currency: 'UAH', status: 'closed' }),
    ).toEqual({ ok: true, data: { updated: 2 } });
    expect(services.cards.get(white.id)).toMatchObject({ account_id: uah.id, currency: 'UAH', status: 'closed' });
    for (const patch of [{ name: 'Gold' }, { last_four: '1111' }])
      expect(services.cards.batchUpdate([black.id], patch)).toMatchObject({ ok: false });
  });

  it('sorting by account orders cards by institution name, account name, and shown number', () => {
    const { services, uah, main } = setup();
    const alpha = addBank(services, 'Alpha');
    const savings = addAccount(services, { institution_id: alpha.id, name: 'Savings', currency: 'UAH' });
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0411' });
    addCard(services, { account_id: main.id, last_four: '0833' });
    addCard(services, { account_id: savings.id, currency: 'UAH', last_four: '0727' });
    expect(services.cards.list({ sortBy: 'account_id', sortOrder: 'asc' }).items.map((card) => card.last_four)).toEqual(
      ['0727', '0833', '0411'],
    );
  });

  it('the cards of an account are listed active first', () => {
    const { services, uah, main } = setup();
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0411', status: 'closed' });
    addCard(services, { account_id: uah.id, name: 'White', currency: 'UAH', last_four: '0833' });
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0727' });
    addCard(services, { account_id: main.id, name: 'Universal', last_four: '4410' });
    expect(services.cards.cardsOf(uah.id).map((card) => [card.name, card.last_four, card.status])).toEqual([
      ['Black', '0727', 'active'],
      ['White', '0833', 'active'],
      ['Black', '0411', 'closed'],
    ]);
    expect(services.cards.cardsOf(9999)).toEqual([]);
  });

  it('choices list active cards before closed ones, with their label', () => {
    const { services, uah, main } = setup();
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0411', status: 'closed' });
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0727' });
    addCard(services, { account_id: main.id, name: 'Universal', last_four: '4410' });
    expect(services.cards.choices().map((card) => [card.label, card.account_id, card.institution_id])).toEqual([
      ['Black UAH •• 0727', uah.id, uah.institution_id],
      ['Universal •• 4410', main.id, main.institution_id],
      ['Black UAH •• 0411', uah.id, uah.institution_id],
    ]);
  });
});
