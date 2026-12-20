import { describe, expect, it } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank, format, setup, step } from './helpers';

describe('StatementFormatService', () => {
  it('a created format is read back whole, with its steps', () => {
    const { services, north, current } = setup();
    const input = format(north.id, {
      account: String(current.id),
      steps: [
        step({
          name: 'Money out',
          filters: [{ column: 'Out', condition: 'not-one-of', values: [''] }],
          columns: { Date: 'date', Out: 'original_amount' },
          fixed: { original_currency: 'EUR' },
          sign: 'invert',
        }),
        step({ name: 'Money in', filters: [{ column: 'Text', condition: 'contains', text: 'salary' }] }),
      ],
    });
    const created = unwrap(services.statementFormats.create(input));
    expect(created).toEqual({ ...input, id: created.id, time_zone: 'UTC', row_order: 'auto', last_used_at: null });
    expect(services.statementFormats.get(created.id)).toEqual(created);
  });

  it('all gives every format whole, and list gives name, institution, account, number of steps, and last use', () => {
    const { services, north, current } = setup();
    const card = unwrap(services.statementFormats.create(format(north.id)));
    const savings = unwrap(
      services.statementFormats.create(
        format(north.id, { name: 'Savings', account: String(current.id), steps: [step(), step({ name: 'Fees' })] }),
      ),
    );
    expect(services.statementFormats.all()).toEqual([card, savings]);
    expect(services.statementFormats.list()).toEqual({
      items: [
        {
          id: card.id,
          name: 'Card',
          institution_id: north.id,
          institution: 'Northbank',
          account_id: null,
          account: null,
          steps: 1,
          time_zone: 'UTC',
          last_used_at: null,
        },
        {
          id: savings.id,
          name: 'Savings',
          institution_id: north.id,
          institution: 'Northbank',
          account_id: current.id,
          account: 'Current 26••••1111',
          steps: 2,
          time_zone: 'UTC',
          last_used_at: null,
        },
      ],
      total: 2,
      totalPages: 1,
      page: 1,
      size: 20,
    });
  });

  it('list is searched by name and filtered by institution', () => {
    const { services, north } = setup();
    const south = addBank(services, 'Southbank');
    unwrap(services.statementFormats.create(format(north.id, { name: 'Card 2025' })));
    unwrap(services.statementFormats.create(format(north.id, { name: 'Savings' })));
    unwrap(services.statementFormats.create(format(south.id, { name: 'Card' })));
    const names = (options: Parameters<typeof services.statementFormats.list>[0]) =>
      services.statementFormats.list(options).items.map((row) => row.name);
    expect(names({ search: 'card' })).toEqual(['Card', 'Card 2025']);
    expect(names({ institution_id: [north.id] })).toEqual(['Card 2025', 'Savings']);
    expect(names({ search: 'card', institution_id: [north.id] })).toEqual(['Card 2025']);
  });

  it('a name that differs only in case is taken', () => {
    const { services, north } = setup();
    unwrap(services.statementFormats.create(format(north.id, { name: 'Card' })));
    expect(services.statementFormats.create(format(north.id, { name: ' CARD ' }))).toEqual({
      ok: false,
      issues: [{ field: 'name', message: 'A format with this name already exists' }],
    });
    expect(services.statementFormats.all()).toHaveLength(1);
  });

  it('a format without a name, an institution, or a step is refused with the issue of the editor', () => {
    const { services, north } = setup();
    expect(services.statementFormats.create(format(north.id, { name: ' ' }))).toEqual({
      ok: false,
      issues: [{ field: 'name', message: 'Name is required' }],
    });
    expect(
      services.statementFormats.create({ ...format(north.id), institution_id: undefined as unknown as number }),
    ).toEqual({
      ok: false,
      issues: [{ field: 'institution_id', message: 'Institution is required' }],
    });
    expect(services.statementFormats.create(format(north.id, { steps: [] }))).toEqual({
      ok: false,
      issues: [{ field: 'steps', message: 'Add at least one step' }],
    });
    expect(services.statementFormats.all()).toEqual([]);
  });

  it('a step that maps no date or no amount is refused and named', () => {
    const { services, north, current } = setup();
    const steps = [
      step({ name: 'Cards' }),
      step({ name: 'Fees', columns: { Amount: 'original_amount' } }),
      step({ name: 'Notes', columns: { Text: 'bank_description' } }),
    ];
    expect(services.statementFormats.create(format(north.id, { account: String(current.id), steps }))).toEqual({
      ok: false,
      issues: [
        { field: 'steps', message: 'Step "Fees" maps no date' },
        { field: 'steps', message: 'Step "Notes" maps no date' },
        { field: 'steps', message: 'Step "Notes" maps no amount' },
      ],
    });
    const dateSetByHandMapsTheField = step({
      name: 'Fees',
      columns: { Amount: 'original_amount' },
      fixed: { date: '2026-01-31' },
    });
    expect(
      services.statementFormats.create(
        format(north.id, { account: String(current.id), steps: [dateSetByHandMapsTheField] }),
      ).ok,
    ).toBe(true);
  });

  it('a format maps Card Number, and a format without any account field still needs the account of the file', () => {
    const { services, north, current } = setup();
    const steps = [
      step({ name: 'Cards', columns: { Date: 'date', Amount: 'original_amount', Card: 'card_number' } }),
      step({ name: 'Accounts', columns: { Date: 'date', Amount: 'original_amount', IBAN: 'account_number' } }),
      step({ name: 'Savings', fixed: { account_id: String(current.id) } }),
      step({ name: 'Fees' }),
    ];
    expect(services.statementFormats.create(format(north.id, { steps }))).toEqual({
      ok: false,
      issues: [{ field: 'steps', message: 'Step "Fees" maps no account' }],
    });
    expect(services.statementFormats.create(format(north.id, { name: 'No fees', steps: steps.slice(0, 3) })).ok).toBe(
      true,
    );
    expect(services.statementFormats.create(format(north.id, { steps, account: String(current.id) })).ok).toBe(true);
  });

  it('the account of a format has to be an account of its institution', () => {
    const { services, north } = setup();
    const south = addBank(services, 'Southbank');
    const other = addAccount(services, { institution_id: south.id, name: 'Other' });
    expect(services.statementFormats.create(format(north.id, { account: String(other.id) }))).toEqual({
      ok: false,
      issues: [{ field: 'account', message: 'Account is not of the institution' }],
    });
    expect(services.statementFormats.create(format(south.id, { account: String(other.id) })).ok).toBe(true);
  });

  it('the account a step sets has to exist', () => {
    const { services, north, current } = setup();
    const setting = (account: string) =>
      format(north.id, {
        account: String(current.id),
        steps: [step({ name: 'Fees', fixed: { account_id: account } })],
      });
    expect(services.statementFormats.create(setting('999'))).toEqual({
      ok: false,
      issues: [{ field: 'steps', message: 'Step "Fees": Not found id=999' }],
    });
    expect(services.statementFormats.create(setting(String(current.id))).ok).toBe(true);
  });

  it('a format with a step that sets an account of Cash or of a crypto exchange is stored', () => {
    const { services, north, current } = setup();
    const exchange = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const spot = addAccount(services, { institution_id: exchange.id, name: 'Main' });
    const wallet = addAccount(services);
    const input = format(north.id, {
      account: String(current.id),
      steps: [
        step(),
        step({ name: 'P2P to exchange', fixed: { account_id: String(spot.id) }, sign: 'invert' }),
        step({ name: 'Cash', fixed: { account_id: String(wallet.id) }, sign: 'invert' }),
      ],
    });
    const created = unwrap(services.statementFormats.create(input));
    expect(services.statementFormats.get(created.id)?.steps).toEqual(input.steps);
    expect(unwrap(services.statementFormats.update(created.id, input)).steps).toEqual(input.steps);
  });

  it('a step that sets an account of another bank or of a broker is refused, and the message names the step', () => {
    const { services, north, current } = setup();
    const south = addBank(services, 'Southbank');
    const broker = unwrap(services.institutions.create({ name: 'Broker', kind: 'broker', code: 'BRK' }));
    const own = format(north.id, { account: String(current.id) });
    const stored = unwrap(services.statementFormats.create(own));
    for (const institution of [south, broker]) {
      const other = addAccount(services, { institution_id: institution.id, name: 'Other' });
      const steps = [step(), step({ name: 'P2P to exchange', fixed: { account_id: String(other.id) } })];
      const refused = {
        ok: false,
        issues: [
          {
            field: 'steps',
            message: 'Step "P2P to exchange": Account must be of the institution, Cash, or a crypto exchange',
          },
        ],
      };
      expect(services.statementFormats.create({ ...own, name: 'New', steps })).toEqual(refused);
      expect(services.statementFormats.update(stored.id, { ...own, steps })).toEqual(refused);
    }
    expect(services.statementFormats.all()).toEqual([stored]);
  });

  it('update replaces the format whole and keeps its last use', () => {
    const { services, north, current } = setup();
    const stored = unwrap(
      services.statementFormats.create(
        format(north.id, {
          account: String(current.id),
          steps: [step(), step({ name: 'Fees' })],
        }),
      ),
    );
    services.statementFormats.markUsed(stored.id);
    const lastUsed = services.statementFormats.get(stored.id)?.last_used_at;
    expect(lastUsed).toEqual(expect.any(Number));
    const replacement = format(north.id, { header: ['Date', 'Amount', 'Card', 'Text'] });
    expect(unwrap(services.statementFormats.update(stored.id, replacement))).toEqual({
      ...replacement,
      id: stored.id,
      time_zone: 'UTC',
      row_order: 'auto',
      last_used_at: lastUsed,
    });
    expect(services.statementFormats.all()).toEqual([
      { ...replacement, id: stored.id, time_zone: 'UTC', row_order: 'auto', last_used_at: lastUsed },
    ]);
  });

  it('update with another name renames the format, and a taken name is refused', () => {
    const { services, north } = setup();
    const card = unwrap(services.statementFormats.create(format(north.id, { name: 'Card' })));
    unwrap(services.statementFormats.create(format(north.id, { name: 'Savings' })));
    expect(unwrap(services.statementFormats.update(card.id, format(north.id, { name: 'Card 2026' }))).name).toBe(
      'Card 2026',
    );
    expect(unwrap(services.statementFormats.update(card.id, format(north.id, { name: 'card 2026' }))).name).toBe(
      'card 2026',
    );
    expect(services.statementFormats.update(card.id, format(north.id, { name: 'SAVINGS' }))).toEqual({
      ok: false,
      issues: [{ field: 'name', message: 'A format with this name already exists' }],
    });
    expect(services.statementFormats.all().map((stored) => stored.name)).toEqual(['card 2026', 'Savings']);
  });

  it('batchDelete removes the selected formats', () => {
    const { services, north } = setup();
    const card = unwrap(services.statementFormats.create(format(north.id, { name: 'Card' })));
    const savings = unwrap(services.statementFormats.create(format(north.id, { name: 'Savings' })));
    unwrap(services.statementFormats.create(format(north.id, { name: 'Broker' })));
    expect(unwrap(services.statementFormats.batchDelete([card.id, savings.id]))).toEqual({
      deleted: 2,
      failed: 0,
      errors: [],
    });
    expect(services.statementFormats.all().map((stored) => stored.name)).toEqual(['Broker']);
    unwrap(services.statementFormats.create(format(north.id, { name: 'Cash' })));
    expect(unwrap(services.statementFormats.batchDelete({ search: 'b', excludeIds: [] })).deleted).toBe(1);
    expect(services.statementFormats.all().map((stored) => stored.name)).toEqual(['Cash']);
  });

  it('a format keeps its time zone, and one created without it has UTC', () => {
    const { services, north } = setup();
    const prague = unwrap(services.statementFormats.create(format(north.id, { time_zone: 'Europe/Prague' })));
    expect(services.statementFormats.get(prague.id)?.time_zone).toBe('Europe/Prague');
    const plain = unwrap(services.statementFormats.create(format(north.id, { name: 'Plain' })));
    expect(services.statementFormats.get(plain.id)?.time_zone).toBe('UTC');
    const updated = unwrap(services.statementFormats.update(prague.id, format(north.id, { time_zone: 'Europe/Kyiv' })));
    expect(updated.time_zone).toBe('Europe/Kyiv');
  });

  it('a format is created with the row order auto, and a row order that is not one of the three fails on row_order', () => {
    const { services, north } = setup();
    const plain = unwrap(services.statementFormats.create(format(north.id)));
    expect(services.statementFormats.get(plain.id)?.row_order).toBe('auto');
    const newest = unwrap(
      services.statementFormats.create(format(north.id, { name: 'Newest', row_order: 'newest-first' })),
    );
    expect(services.statementFormats.get(newest.id)?.row_order).toBe('newest-first');
    const issue = { field: 'row_order', message: 'Row order is not recognized' };
    const sideways = { row_order: 'sideways' as never };
    expect(services.statementFormats.create(format(north.id, { name: 'Odd', ...sideways }))).toEqual({
      ok: false,
      issues: [issue],
    });
    expect(services.statementFormats.update(plain.id, format(north.id, sideways))).toEqual({
      ok: false,
      issues: [issue],
    });
  });

  it('a time zone the catalog does not have is refused on time_zone', () => {
    const { services, north } = setup();
    const issue = { field: 'time_zone', message: 'Time zone is not recognized' };
    expect(services.statementFormats.create(format(north.id, { time_zone: 'Europe/Atlantis' }))).toEqual({
      ok: false,
      issues: [issue],
    });
    const stored = unwrap(services.statementFormats.create(format(north.id)));
    expect(services.statementFormats.update(stored.id, format(north.id, { time_zone: 'Etc/GMT+5' }))).toEqual({
      ok: false,
      issues: [issue],
    });
  });

  it('list answers the time zone of every format', () => {
    const { services, north } = setup();
    unwrap(services.statementFormats.create(format(north.id, { time_zone: 'Europe/Prague' })));
    unwrap(services.statementFormats.create(format(north.id, { name: 'Savings' })));
    expect(services.statementFormats.list().items.map((row) => [row.name, row.time_zone])).toEqual([
      ['Card', 'Europe/Prague'],
      ['Savings', 'UTC'],
    ]);
  });

  it('a format keeps the card of its account, and a card of another account or without an account is refused', () => {
    const { services, north, current } = setup();
    const savings = addAccount(services, { institution_id: north.id, name: 'Savings' });
    const black = unwrap(services.cards.create({ account_id: current.id, name: 'Black', last_four: '0727' }));
    const created = unwrap(
      services.statementFormats.create(format(north.id, { account: String(current.id), card: String(black.id) })),
    );
    expect(services.statementFormats.get(created.id)).toMatchObject({
      account: String(current.id),
      card: String(black.id),
    });
    const refused = {
      ok: false,
      issues: [{ field: 'card', message: 'Card must belong to the account of the format' }],
    };
    expect(
      services.statementFormats.create(
        format(north.id, { name: 'Other', account: String(savings.id), card: String(black.id) }),
      ),
    ).toEqual(refused);
    expect(services.statementFormats.create(format(north.id, { name: 'Other', card: String(black.id) }))).toEqual(
      refused,
    );
    expect(
      services.statementFormats.create(format(north.id, { name: 'Other', account: String(current.id), card: '9999' })),
    ).toEqual({ ok: false, issues: [{ field: 'card', message: 'Not found id=9999' }] });
  });

  it('a deleted card, or one moved to another account, leaves the format with its account and no card', () => {
    const { services, north, current } = setup();
    const savings = addAccount(services, { institution_id: north.id, name: 'Savings' });
    const black = unwrap(services.cards.create({ account_id: current.id, name: 'Black', last_four: '0727' }));
    const white = unwrap(services.cards.create({ account_id: current.id, name: 'White', last_four: '0833' }));
    const first = unwrap(
      services.statementFormats.create(format(north.id, { account: String(current.id), card: String(black.id) })),
    );
    const second = unwrap(
      services.statementFormats.create(
        format(north.id, { name: 'Second', account: String(current.id), card: String(white.id) }),
      ),
    );
    unwrap(services.cards.batchDelete([black.id]));
    unwrap(services.cards.update(white.id, { account_id: savings.id }));
    for (const id of [first.id, second.id]) {
      const stored = services.statementFormats.get(id);
      expect(stored?.account).toBe(String(current.id));
      expect(stored).not.toHaveProperty('card');
    }
  });

  it('a step whose amount includes the commission is read back with the flag; one with it false, without it', () => {
    const { services, north, current } = setup();
    const columns = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
    const created = unwrap(
      services.statementFormats.create(
        format(north.id, {
          account: String(current.id),
          steps: [
            step({ name: 'Card', columns, amount_includes_commission: true }),
            step({ name: 'Fees', columns, amount_includes_commission: false }),
          ],
        }),
      ),
    );
    expect(services.statementFormats.get(created.id)?.steps).toEqual([
      step({ name: 'Card', columns, amount_includes_commission: true }),
      step({ name: 'Fees', columns }),
    ]);
  });

  it('a step whose amount includes the commission and that gives no commission is refused and named', () => {
    const { services, north, current } = setup();
    const steps = [step({ name: 'Card', amount_includes_commission: true })];
    expect(services.statementFormats.create(format(north.id, { account: String(current.id), steps }))).toEqual({
      ok: false,
      issues: [{ field: 'steps', message: 'Step "Card" maps no commission' }],
    });
    const commissionSetByHandGivesIt = step({
      name: 'Card',
      amount_includes_commission: true,
      fixed: { bank_commission_amount: '1' },
    });
    expect(
      services.statementFormats.create(
        format(north.id, { account: String(current.id), steps: [commissionSetByHandGivesIt] }),
      ).ok,
    ).toBe(true);
  });

  it('a step whose amount includes the commission takes only a sign rule that keeps the sign', () => {
    const { services, north, current } = setup();
    const columns = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
    const steps = (['absolute', 'negative', 'non-positive'] as const).map((sign) =>
      step({ name: sign, columns, sign, amount_includes_commission: true }),
    );
    const message = (name: string) =>
      `Step "${name}": Amount includes commission needs As is, Invert, Only positive, or Non-negative`;
    expect(services.statementFormats.create(format(north.id, { account: String(current.id), steps }))).toEqual({
      ok: false,
      issues: ['absolute', 'negative', 'non-positive'].map((name) => ({ field: 'steps', message: message(name) })),
    });
    const kept = (['as-is', 'invert', 'positive', 'non-negative'] as const).map((sign) =>
      step({ name: sign, columns, sign, amount_includes_commission: true }),
    );
    expect(services.statementFormats.create(format(north.id, { account: String(current.id), steps: kept })).ok).toBe(
      true,
    );
  });

  const withFee = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };

  it('who paid the commission is read back only when it is the other side of a step whose amount includes it', () => {
    const { services, north, current } = setup();
    const included = { columns: withFee, amount_includes_commission: true };
    const created = unwrap(
      services.statementFormats.create(
        format(north.id, {
          account: String(current.id),
          steps: [
            step({ name: 'Cash', ...included, commission_paid_by: 'other-side' }),
            step({ name: 'Card', ...included, commission_paid_by: 'this-account' }),
            step({ name: 'Old', ...included }),
            step({ name: 'Fees', columns: withFee, commission_paid_by: 'other-side' }),
          ],
        }),
      ),
    );
    expect(services.statementFormats.get(created.id)?.steps).toEqual([
      step({ name: 'Cash', ...included, commission_paid_by: 'other-side' }),
      step({ name: 'Card', ...included }),
      step({ name: 'Old', ...included }),
      step({ name: 'Fees', columns: withFee }),
    ]);
  });

  it('a commission paid by the other side takes every sign rule', () => {
    const { services, north, current } = setup();
    const signs = ['as-is', 'absolute', 'invert', 'negative', 'positive', 'non-negative', 'non-positive'] as const;
    const steps = signs.map((sign) =>
      step({
        name: sign,
        columns: withFee,
        sign,
        amount_includes_commission: true,
        commission_paid_by: 'other-side',
      }),
    );
    expect(services.statementFormats.create(format(north.id, { account: String(current.id), steps })).ok).toBe(true);
  });

  it('another payer of the commission is refused and names its step', () => {
    const { services, north, current } = setup();
    const steps = [
      step({
        name: 'Cash',
        columns: withFee,
        amount_includes_commission: true,
        commission_paid_by: 'nobody' as 'other-side',
      }),
    ];
    expect(services.statementFormats.create(format(north.id, { account: String(current.id), steps }))).toEqual({
      ok: false,
      issues: [{ field: 'steps', message: 'Step "Cash": Commission paid by must be This account or The other side' }],
    });
  });
});
