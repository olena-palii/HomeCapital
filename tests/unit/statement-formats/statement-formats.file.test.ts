import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { addAccount, addBank, format, step } from './helpers';

/** Services whose save dialog answers a file in a new folder; `saved` reads what was written there. */
function withFile() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'formats-')), 'formats.json');
  const services = createServices(
    memoryDb(),
    new FakeRatesClient(() => undefined),
    () => NOW,
    () => Promise.resolve(file),
  );
  return { services, saved: () => readFileSync(file, 'utf8') };
}

type Services = ReturnType<typeof withFile>['services'];

/** Northbank with the accounts Current 26••••1111 and Savings, added in this order. */
function northbank(services: Services) {
  const north = addBank(services, 'Northbank');
  const current = addAccount(services, { institution_id: north.id, name: 'Current', account_number: '26201111' });
  const savings = addAccount(services, { institution_id: north.id, name: 'Savings' });
  return { north, current, savings };
}

/** The formats of the text of a formats file. */
const formatsOf = (text: string) => (JSON.parse(text) as { formats: Record<string, unknown>[] }).formats;

/** A crypto exchange with an account, by default Main of Binance. */
function addExchange(services: Services, name = 'Binance', account = 'Main') {
  const exchange = unwrap(services.institutions.create({ name, kind: 'exchange' }));
  return addAccount(services, { institution_id: exchange.id, name: account });
}

/** What each step of a format sets as its account. */
const accountsOfSteps = (item: { steps?: unknown }) =>
  (item.steps as { fixed: Record<string, string> }[]).map((each) => each.fixed.account_id);

/** A formats file with one format of Northbank whose step sets the account of this name. */
const fileSetting = (account: string) =>
  JSON.stringify({
    formats: [
      {
        name: 'Card',
        institution: 'Northbank',
        account: 'Current 26••••1111',
        header: ['Date', 'Amount'],
        steps: [step({ name: 'P2P to exchange', fixed: { account_id: account } })],
      },
    ],
  });

/** The stored formats without their ids. */
function storedFormats(services: Services) {
  return services.statementFormats.all().map(({ id, ...rest }) => {
    void id;
    return rest;
  });
}

describe('StatementFormatService: formats as a file', () => {
  it('exported formats are imported into a clean database as they were', async () => {
    const { services, saved } = withFile();
    const { north, current, savings } = northbank(services);
    unwrap(
      services.statementFormats.create(
        format(north.id, {
          account: String(current.id),
          steps: [
            step({ name: 'Cards' }),
            step({ name: 'Savings', fixed: { account_id: String(savings.id), original_currency: 'EUR' } }),
          ],
        }),
      ),
    );
    unwrap(services.statementFormats.create(format(north.id, { name: 'Other' })));
    expect(unwrap(await services.statementFormats.exportFile({}))).toMatchObject({ saved: true });

    const clean = withFile().services;
    // Added in another order, so the ids differ.
    addBank(clean, 'Southbank');
    const other = northbank(clean);
    expect(unwrap(clean.statementFormats.importFile(saved()))).toEqual({ imported: 2, replaced: 0, existing: [] });
    const ids = (text: string | undefined) =>
      text === String(current.id)
        ? String(other.current.id)
        : text === String(savings.id)
          ? String(other.savings.id)
          : text;
    expect(storedFormats(clean)).toEqual(
      storedFormats(services).map((stored) => ({
        ...stored,
        institution_id: other.north.id,
        ...(stored.account ? { account: ids(stored.account) } : {}),
        steps: stored.steps.map((s) => ({
          ...s,
          fixed: s.fixed.account_id ? { ...s.fixed, account_id: ids(s.fixed.account_id) as string } : s.fixed,
        })),
      })),
    );
  });

  it('a formats file names the account by its name and its shown number', async () => {
    const { services, saved } = withFile();
    const { north, current, savings } = northbank(services);
    const steps = [step({ name: 'Savings', fixed: { account_id: String(savings.id) } })];
    unwrap(services.statementFormats.create(format(north.id, { account: String(current.id), steps })));
    unwrap(await services.statementFormats.exportFile({}));
    expect(JSON.parse(saved())).toEqual({
      formats: [
        {
          name: 'Card',
          institution: 'Northbank',
          account: 'Current 26••••1111',
          header: ['Date', 'Amount', 'Card'],
          steps: [{ ...steps[0], fixed: { account_id: 'Savings' } }],
          time_zone: 'UTC',
          row_order: 'auto',
        },
      ],
    });
  });

  it('a file with a stored name stores nothing and answers the names', () => {
    const { services } = withFile();
    const { north } = northbank(services);
    unwrap(services.statementFormats.create(format(north.id, { name: 'Card', header: ['Date', 'Amount', 'Old'] })));
    const file = services.statementFormats.toFile();
    const text = JSON.stringify({
      formats: [
        { ...formatsOf(file)[0], name: 'CARD', header: ['Date', 'Amount', 'Card'] },
        { ...formatsOf(file)[0], name: 'New' },
      ],
    });
    expect(unwrap(services.statementFormats.importFile(text))).toEqual({
      imported: 0,
      replaced: 0,
      existing: ['CARD'],
    });
    expect(storedFormats(services).map((stored) => [stored.name, stored.header])).toEqual([
      ['Card', ['Date', 'Amount', 'Old']],
    ]);
  });

  it('with replace the stored formats of those names are replaced', () => {
    const { services } = withFile();
    const { north } = northbank(services);
    const card = unwrap(services.statementFormats.create(format(north.id, { header: ['Date', 'Amount', 'Old'] })));
    services.statementFormats.markUsed(card.id);
    const [stored] = formatsOf(services.statementFormats.toFile());
    const text = JSON.stringify({
      formats: [
        { ...stored, header: ['Date', 'Amount', 'Card'] },
        { ...stored, name: 'New' },
      ],
    });
    expect(unwrap(services.statementFormats.importFile(text, { replace: true }))).toEqual({
      imported: 1,
      replaced: 1,
      existing: [],
    });
    expect(services.statementFormats.all().map((f) => [f.id === card.id, f.name, f.header, f.last_used_at])).toEqual([
      [true, 'Card', ['Date', 'Amount', 'Card'], Math.floor(NOW.getTime() / 1000)],
      [false, 'New', ['Date', 'Amount', 'Old'], null],
    ]);
  });

  it('an institution or an account the database lacks is an issue that names it', () => {
    const { services } = withFile();
    northbank(services);
    const base = { header: ['Date', 'Amount'], steps: [step()] };
    const text = JSON.stringify({
      formats: [
        { ...base, name: 'South', institution: 'Southbank', account: 'Current 26••••1111' },
        { ...base, name: 'Card', institution: 'Northbank', account: 'Black' },
        {
          ...base,
          name: 'Fees',
          institution: 'Northbank',
          account: 'Current 26••••1111',
          steps: [step({ fixed: { account_id: 'Gold' } })],
        },
      ],
    });
    expect(services.statementFormats.importFile(text)).toEqual({
      ok: false,
      issues: [
        { field: 'formats', message: 'Format "South": Institution "Southbank" is not found' },
        { field: 'formats', message: 'Format "Card": Account "Black" is not found' },
        { field: 'formats', message: 'Format "Fees": Account "Gold" is not found' },
      ],
    });
    expect(services.statementFormats.all()).toEqual([]);
  });

  it('a formats file names an account of another institution with its institution, and the import of the file finds it', () => {
    const { services } = withFile();
    const { north, current, savings } = northbank(services);
    const steps = [
      step({ name: 'Savings', fixed: { account_id: String(savings.id) } }),
      step({ name: 'P2P to exchange', fixed: { account_id: String(addExchange(services).id) } }),
      step({ name: 'Cash', fixed: { account_id: String(addAccount(services).id) } }),
    ];
    unwrap(services.statementFormats.create(format(north.id, { account: String(current.id), steps })));
    const text = services.statementFormats.toFile();
    expect(accountsOfSteps(formatsOf(text)[0])).toEqual(['Savings', 'Binance - Main', 'Cash - Wallet']);

    const clean = withFile().services;
    // Added in another order, so the ids differ.
    const wallet = addAccount(clean);
    const exchange = addExchange(clean);
    const other = northbank(clean);
    unwrap(clean.statementFormats.importFile(text));
    expect(accountsOfSteps(clean.statementFormats.all()[0])).toEqual(
      [other.savings, exchange, wallet].map((account) => String(account.id)),
    );
  });

  it('an account of the institution is found before one of another institution that reads the same', () => {
    const { services } = withFile();
    const { north, current } = northbank(services);
    addExchange(services);
    const own = addAccount(services, { institution_id: north.id, name: 'Binance - Main' });
    unwrap(services.statementFormats.importFile(fileSetting('Binance - Main')));
    const [stored] = services.statementFormats.all();
    expect([stored.account, ...accountsOfSteps(stored)]).toEqual([String(current.id), String(own.id)]);
  });

  it('an account of Cash or of a crypto exchange the database lacks, or has twice, is an issue that names it', () => {
    const { services } = withFile();
    northbank(services);
    const missing = (name: string) => ({
      ok: false,
      issues: [{ field: 'formats', message: `Format "Card": Account "${name}" is not found` }],
    });
    expect(services.statementFormats.importFile(fileSetting('Binance - Main'))).toEqual(missing('Binance - Main'));
    expect(services.statementFormats.importFile(fileSetting('Cash - Wallet'))).toEqual(missing('Cash - Wallet'));
    // An account of another bank is none a step may set.
    addAccount(services, { institution_id: addBank(services, 'Southbank').id, name: 'Main' });
    expect(services.statementFormats.importFile(fileSetting('Southbank - Main'))).toEqual(missing('Southbank - Main'));
    // Two accounts that read the same: the institution and the name are split at another hyphen.
    addExchange(services, 'Binance', 'Spot - Main');
    addExchange(services, 'Binance - Spot', 'Main');
    expect(services.statementFormats.importFile(fileSetting('Binance - Spot - Main'))).toEqual(
      missing('Binance - Spot - Main'),
    );
    expect(services.statementFormats.all()).toEqual([]);
  });

  it('a format of the file that the editor would refuse is refused', () => {
    const { services } = withFile();
    northbank(services);
    const text = JSON.stringify({
      formats: [
        { name: 'Card', institution: 'Northbank', account: 'Savings', header: ['Date', 'Amount'], steps: [step()] },
        {
          name: 'Fees',
          institution: 'Northbank',
          header: ['Date', 'Amount'],
          steps: [step({ name: 'Fees', columns: { Amount: 'original_amount' } })],
        },
        { name: ' ', institution: 'Northbank', account: 'Savings', header: [], steps: [step()] },
      ],
    });
    expect(services.statementFormats.importFile(text)).toEqual({
      ok: false,
      issues: [
        { field: 'formats', message: 'Format "Fees": Step "Fees" maps no date' },
        { field: 'formats', message: 'Format "Fees": Step "Fees" maps no account' },
        { field: 'formats', message: 'Format " ": Name is required' },
      ],
    });
    expect(services.statementFormats.importFile('not json')).toEqual({
      ok: false,
      issues: [{ message: 'The file is not a file of statement formats' }],
    });
    expect(services.statementFormats.all()).toEqual([]);
  });

  it('a file whose formats are not of the shape of a format is refused and never throws', () => {
    const { services } = withFile();
    northbank(services);
    const valid = { name: 'Card', institution: 'Northbank', header: ['Date', 'Amount'], steps: [step()] };
    const refused = { ok: false, issues: [{ message: 'The file is not a file of statement formats' }] };
    for (const item of [
      null,
      7,
      'Card',
      { ...valid, name: 3 },
      { ...valid, institution: undefined },
      { ...valid, header: undefined },
      { ...valid, header: ['Date', 1] },
      { ...valid, steps: 'Cards' },
      { ...valid, steps: [null] },
      { ...valid, steps: [{ ...step(), columns: undefined }] },
      { ...valid, steps: [{ ...step(), filters: 'none' }] },
    ])
      expect(services.statementFormats.importFile(JSON.stringify({ formats: [valid, item] }))).toEqual(refused);
    expect(services.statementFormats.all()).toEqual([]);
  });

  it('a step whose account no longer exists is written without an account', () => {
    const { services } = withFile();
    const { north, current, savings } = northbank(services);
    const steps = [step({ name: 'Savings', fixed: { account_id: String(savings.id), original_currency: 'EUR' } })];
    unwrap(services.statementFormats.create(format(north.id, { account: String(current.id), steps })));
    unwrap(services.accounts.delete(savings.id));
    expect(formatsOf(services.statementFormats.toFile())[0].steps).toEqual([
      { ...steps[0], fixed: { original_currency: 'EUR' } },
    ]);
  });

  it('exported formats are imported with their time zones, and a format of a file without one is read as UTC', async () => {
    const { services, saved } = withFile();
    const { north } = northbank(services);
    unwrap(services.statementFormats.create(format(north.id, { time_zone: 'Europe/Prague' })));
    unwrap(await services.statementFormats.exportFile({}));
    expect(formatsOf(saved())[0].time_zone).toBe('Europe/Prague');

    const clean = withFile().services;
    northbank(clean);
    unwrap(clean.statementFormats.importFile(saved()));
    expect(clean.statementFormats.all().map((f) => f.time_zone)).toEqual(['Europe/Prague']);

    const older = withFile().services;
    northbank(older);
    const withoutZone = formatsOf(saved()).map(({ time_zone: zone, ...rest }) => {
      void zone;
      return rest;
    });
    unwrap(older.statementFormats.importFile(JSON.stringify({ formats: withoutZone })));
    expect(older.statementFormats.all().map((f) => f.time_zone)).toEqual(['UTC']);
  });

  it('the formats file keeps row_order, and a format of a file without one is read as auto', async () => {
    const { services, saved } = withFile();
    const { north } = northbank(services);
    unwrap(services.statementFormats.create(format(north.id, { row_order: 'oldest-first' })));
    unwrap(await services.statementFormats.exportFile({}));
    expect(formatsOf(saved())[0].row_order).toBe('oldest-first');

    const clean = withFile().services;
    northbank(clean);
    unwrap(clean.statementFormats.importFile(saved()));
    expect(clean.statementFormats.all().map((f) => f.row_order)).toEqual(['oldest-first']);

    const older = withFile().services;
    northbank(older);
    const withoutOrder = formatsOf(saved()).map(({ row_order: order, ...rest }) => {
      void order;
      return rest;
    });
    unwrap(older.statementFormats.importFile(JSON.stringify({ formats: withoutOrder })));
    expect(older.statementFormats.all().map((f) => f.row_order)).toEqual(['auto']);
  });

  it('a formats file names the card of a format by its name, currency, and last four digits', async () => {
    const { services, saved } = withFile();
    const { north, current } = northbank(services);
    const black = unwrap(
      services.cards.create({ account_id: current.id, name: 'Black', currency: 'UAH', last_four: '0727' }),
    );
    unwrap(services.statementFormats.create(format(north.id, { account: String(current.id), card: String(black.id) })));
    unwrap(await services.statementFormats.exportFile({}));
    expect(formatsOf(saved())[0]).toMatchObject({ account: 'Current 26••••1111', card: 'Black UAH •• 0727' });

    const other = withFile();
    const target = northbank(other.services);
    const card = unwrap(
      other.services.cards.create({ account_id: target.current.id, name: 'Black', currency: 'UAH', last_four: '0727' }),
    );
    expect(other.services.statementFormats.importFile(saved())).toMatchObject({ ok: true, data: { imported: 1 } });
    expect(other.services.statementFormats.all()[0]).toMatchObject({ card: String(card.id) });

    const missing = withFile();
    northbank(missing.services);
    expect(missing.services.statementFormats.importFile(saved())).toEqual({
      ok: false,
      issues: [{ field: 'formats', message: 'Format "Card": Card "Black UAH •• 0727" is not found' }],
    });
  });

  it('exported formats are imported with the flag of their steps, written only on a step that has it', () => {
    const { services } = withFile();
    const { north, current } = northbank(services);
    const columns = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
    unwrap(
      services.statementFormats.create(
        format(north.id, {
          account: String(current.id),
          steps: [step({ name: 'Card', columns, amount_includes_commission: true }), step({ name: 'Fees' })],
        }),
      ),
    );
    const text = services.statementFormats.toFile();
    const steps = formatsOf(text)[0].steps as Record<string, unknown>[];
    expect(steps.map((each) => each.amount_includes_commission)).toEqual([true, undefined]);
    expect('amount_includes_commission' in steps[1]).toBe(false);

    const clean = withFile().services;
    northbank(clean);
    unwrap(clean.statementFormats.importFile(text));
    expect(clean.statementFormats.all()[0].steps.map((each) => each.amount_includes_commission)).toEqual([
      true,
      undefined,
    ]);
  });

  it('exported formats are imported with who paid the commission, written only when it is the other side; another value refuses the file', () => {
    const { services } = withFile();
    const { north, current } = northbank(services);
    const columns = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
    const included = { columns, amount_includes_commission: true };
    unwrap(
      services.statementFormats.create(
        format(north.id, {
          account: String(current.id),
          steps: [
            step({ name: 'Card', ...included }),
            step({ name: 'Cash', ...included, sign: 'absolute', commission_paid_by: 'other-side' }),
          ],
        }),
      ),
    );
    const text = services.statementFormats.toFile();
    const steps = formatsOf(text)[0].steps as Record<string, unknown>[];
    expect('commission_paid_by' in steps[0]).toBe(false);
    expect(steps[1].commission_paid_by).toBe('other-side');

    const clean = withFile().services;
    northbank(clean);
    unwrap(clean.statementFormats.importFile(text));
    expect(clean.statementFormats.all()[0].steps).toEqual(services.statementFormats.all()[0].steps);

    expect(clean.statementFormats.importFile(text.replace('"other-side"', '"nobody"'), { replace: true })).toEqual({
      ok: false,
      issues: [{ message: 'The file is not a file of statement formats' }],
    });
  });
});
