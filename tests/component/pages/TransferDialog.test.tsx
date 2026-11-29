import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { SaveErrors } from '../../../src/components/data';
import { TransferDialog } from '../../../src/pages/transfers/TransferDialog';
import type { TransferValues } from '../../../src/pages/transfers/transfers';
import { ACCOUNTS, CRYPTO_ACCOUNTS, CURRENCIES } from './transfer-fixtures';
import type { AccountChoice } from './transfer-fixtures';

const TYPES = [
  { value: 'transfer', label: 'Transfer' },
  { value: 'atm', label: 'ATM' },
  { value: 'fx', label: 'FX' },
  { value: 'crypto', label: 'Crypto' },
] as const;

/** Every crypto currency with its name. */
const CRYPTO = [
  { code: 'BTC', name: 'Bitcoin' },
  { code: 'USDT', name: 'Tether' },
];

/** The values Add opens with: nothing chosen, EUR, the day the page was opened. */
const NEW: TransferValues = {
  type: 'transfer',
  from_account_id: '',
  sent_amount: '',
  sent_currency: 'EUR',
  sent_date: '2025-03-10',
  sent_description: '',
  to_account_id: '',
  received_amount: '',
  received_currency: 'EUR',
  received_date: '2025-03-10',
  received_description: '',
};

/** Renders the dialog; `onSave` answers that the transfer was saved unless told otherwise. */
async function open(
  props: {
    mode?: 'add' | 'edit';
    initial?: Partial<TransferValues>;
    errors?: SaveErrors | null;
    /** The save never answers. */
    pending?: boolean;
    /** The accounts the dialog offers; those of the bank and of Cash unless given. */
    accounts?: AccountChoice[];
  } = {},
) {
  const onSave = vi.fn<(values: TransferValues) => Promise<SaveErrors | null>>(() =>
    props.pending ? new Promise(() => {}) : Promise.resolve(props.errors ?? null),
  );
  const mode = props.mode ?? 'add';
  const screen = await render(
    <TransferDialog
      mode={mode}
      initial={{ ...NEW, ...props.initial }}
      accounts={props.accounts ?? ACCOUNTS}
      currencies={CURRENCIES}
      cryptoCurrencies={CRYPTO}
      typeOptions={TYPES}
      onSave={onSave}
      onClose={() => {}}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: mode === 'add' ? 'Add Transfer' : 'Edit Transfer' });
  /** A control of a card by its full name: "From Account *" is Account of the sender, "Received Date *" Date of the recipient. */
  const field = (role: 'combobox' | 'textbox', name: string) => {
    const [, side, rest] = /^(From|Sent|To|Received) (.*)$/.exec(name) as unknown as [string, string, string];
    const card = side === 'From' || side === 'Sent' ? 'From · Sender' : 'To · Recipient';
    return dialog
      .getByRole('region', { name: card })
      .getByRole(role, { name: rest.startsWith('Amount') ? name : rest });
  };
  const pick = async (name: string, option: string | RegExp) => {
    await field('combobox', name).click();
    await screen.getByRole('option', { name: option }).click();
  };
  const text = (name: string) => field('textbox', name);
  const type = (name: string) => dialog.getByRole('group', { name: 'Type' }).getByRole('radio', { name });
  const save = async () => {
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => onSave.mock.calls.length).toBeGreaterThan(0);
    return onSave.mock.lastCall?.[0] as TransferValues;
  };
  return { screen, dialog, field, pick, text, type, save, onSave };
}

describe('Transfer dialog sides', () => {
  it('Add opens with Both sides, type Transfer, and both cards', async () => {
    const { dialog, type } = await open();
    await expect.element(dialog.getByRole('radio', { name: 'Both sides' })).toBeChecked();
    await expect.element(type('Transfer')).toBeChecked();
    await expect.element(dialog.getByText('Auto-detected')).toBeVisible();
    await expect.element(dialog.getByRole('region', { name: 'From · Sender' })).toBeVisible();
    await expect.element(dialog.getByRole('region', { name: 'To · Recipient' })).toBeVisible();
    expect(dialog.getByRole('status').query()).toBeNull();
  });

  it('Sent only and Received only leave one card with its warning, and Save sends that side only', async () => {
    const { dialog, pick, text, save } = await open();
    await pick('From Account *', 'Monobank - Black');
    await text('Sent Amount *').fill('100');
    await dialog.getByRole('radio', { name: 'Sent only' }).click();
    await expect.element(dialog.getByRole('status')).toHaveTextContent('Link the incoming transfer later.');
    expect(dialog.getByRole('region', { name: 'To · Recipient' }).query()).toBeNull();
    expect(dialog.getByRole('button', { name: 'Swap' }).query()).toBeNull();
    expect(dialog.getByText('Auto-detected').query()).toBeNull();
    expect(await save()).toMatchObject({
      from_account_id: '1',
      sent_amount: '100',
      to_account_id: '',
      received_amount: '',
      received_currency: '',
      received_date: '',
      received_description: '',
    });

    await dialog.getByRole('radio', { name: 'Received only' }).click();
    await expect.element(dialog.getByRole('status')).toHaveTextContent('Link the outgoing transfer later.');
    expect(dialog.getByRole('region', { name: 'From · Sender' }).query()).toBeNull();
    // The fields of the only side are open, with no Edit.
    await expect.element(text('Received Amount *')).toHaveValue('100');
    expect(dialog.getByRole('button', { name: 'Edit' }).query()).toBeNull();
    await pick('To Account *', 'Cash - Wallet');
    expect(await save()).toMatchObject({
      from_account_id: '',
      sent_amount: '',
      to_account_id: '4',
      received_amount: '100',
    });
  });
});

describe('Transfer dialog recipient', () => {
  it('in Syncing the recipient is as the sender; Edit gives it values of its own, and Sync makes it as the sender again', async () => {
    const { dialog, text } = await open();
    const card = dialog.getByRole('region', { name: 'To · Recipient' });
    await text('Sent Amount *').fill('500');
    await text('Sent Description').fill('Savings');
    await expect.element(card.getByText('Received 500.00 EUR on 2025-03-10')).toBeVisible();
    // The amount stands out in the line.
    expect(card.getByText('500.00 EUR', { exact: true }).element().tagName).toBe('STRONG');
    expect(text('Received Amount *').query()).toBeNull();

    await card.getByRole('button', { name: 'Edit' }).click();
    await expect.element(card.getByRole('button', { name: 'Sync' })).toBeVisible();
    await expect.element(text('Received Amount *')).toHaveValue('500');
    await expect.element(text('Received Description')).toHaveValue('Savings');
    await text('Received Amount *').fill('495');
    // In Editing nothing of the recipient follows the sender.
    await text('Sent Amount *').fill('600');
    await text('Sent Description').fill('Savings March');
    await expect.element(text('Received Amount *')).toHaveValue('495');
    await expect.element(text('Received Description')).toHaveValue('Savings');

    await card.getByRole('button', { name: 'Sync' }).click();
    await expect.element(card.getByText('Received 600.00 EUR on 2025-03-10')).toBeVisible();
    await expect.element(card.getByRole('button', { name: 'Edit' })).toBeVisible();
    await text('Sent Amount *').fill('700');
    await expect.element(card.getByText('Received 700.00 EUR on 2025-03-10')).toBeVisible();
  });
});

describe('Transfer dialog type', () => {
  it('an account with a currency sets the currency of its card, and two currencies make an FX with the fields open', async () => {
    const { dialog, field, pick, text, type } = await open();
    await pick('To Account *', 'Monobank - Koruna CZK');
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('CZK');
    // The currency of an account that has one cannot be changed; that of another account can.
    await expect.element(field('combobox', 'Received Currency *')).toBeDisabled();
    await expect.element(field('combobox', 'Sent Currency *')).toBeEnabled();
    await expect.element(type('FX')).toBeChecked();
    await expect.element(dialog.getByText('Auto-detected')).toBeVisible();
    // Another currency is received in an amount of its own.
    await text('Sent Amount *').fill('100');
    await expect.element(text('Received Amount *')).toHaveValue('');
    // The recipient is in Editing, and can be made as the sender again.
    await expect.element(dialog.getByRole('button', { name: 'Sync' })).toBeVisible();

    await pick('From Account *', 'Monobank - Koruna CZK');
    await expect.element(field('combobox', 'Sent Currency *')).toHaveTextContent('CZK');
    await expect.element(type('Transfer')).toBeChecked();
  });

  it('an account of Cash with another account makes an ATM, received the day it was sent', async () => {
    const { dialog, pick, text, type } = await open();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', 'Cash - Wallet');
    await expect.element(type('ATM')).toBeChecked();
    await expect.element(dialog.getByText('Same-day cash movement')).toBeVisible();
    await dialog.getByRole('region', { name: 'To · Recipient' }).getByRole('button', { name: 'Edit' }).click();
    await expect.element(text('Received Date *')).toBeDisabled();
    await expect.element(dialog.getByText('Same day')).toBeVisible();
    await text('Sent Date *').fill('2025-03-05');
    await expect.element(text('Received Date *')).toHaveValue('2025-03-05');

    // A type chosen by hand stays until an account or a currency changes.
    await type('Transfer').click();
    expect(dialog.getByText('Auto-detected').query()).toBeNull();
    await text('Sent Amount *').fill('20');
    await expect.element(type('Transfer')).toBeChecked();
    await pick('To Account *', /White/);
    await expect.element(type('Transfer')).toBeChecked();
    await pick('To Account *', 'Cash - Wallet');
    await expect.element(type('ATM')).toBeChecked();
  });
});

describe('Transfer dialog FX by hand', () => {
  it('FX chosen for one currency gives the recipient the first other currency, in Editing', async () => {
    const { dialog, field, text, type, save } = await open();
    await text('Sent Amount *').fill('100');
    await type('FX').click();
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('USD');
    await expect.element(dialog.getByRole('button', { name: 'Sync' })).toBeVisible();
    expect(dialog.getByText('Auto-detected').query()).toBeNull();
    expect(await save()).toMatchObject({ type: 'fx', sent_currency: 'EUR', received_currency: 'USD' });
  });

  it('FX chosen for a To account in the currency of the sender clears that account and takes another currency', async () => {
    const { dialog, field, pick, type, save } = await open();
    await pick('From Account *', 'Monobank - Koruna CZK');
    await pick('To Account *', 'Monobank - Koruna CZK');
    await type('FX').click();
    const to = dialog.getByRole('region', { name: 'To · Recipient' }).getByRole('combobox', { name: 'Account *' });
    await expect.element(to).toHaveTextContent('Select account...');
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('EUR');
    await expect.element(field('combobox', 'Received Currency *')).toBeEnabled();
    expect(await save()).toMatchObject({
      type: 'fx',
      from_account_id: '3',
      sent_currency: 'CZK',
      to_account_id: '',
      received_currency: 'EUR',
    });
  });

  it('FX chosen for two currencies changes nothing', async () => {
    const { field, pick, type } = await open();
    // An account of Cash and a bank account in another currency: an ATM by itself.
    await pick('From Account *', 'Cash - Wallet');
    await pick('To Account *', 'Monobank - Koruna CZK');
    await expect.element(type('ATM')).toBeChecked();
    await type('FX').click();
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('CZK');
    await expect.element(field('combobox', 'Received Currency *')).toBeDisabled();
  });
});

describe('Transfer dialog ATM by hand', () => {
  it('ATM chosen for two accounts of one kind clears the To account; one of Cash and another stay', async () => {
    const { dialog, pick, type } = await open();
    const to = dialog.getByRole('region', { name: 'To · Recipient' }).getByRole('combobox', { name: 'Account *' });
    // Two bank accounts.
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', /White/);
    await type('ATM').click();
    await expect.element(to).toHaveTextContent('Select account...');
    await expect.element(type('ATM')).toBeChecked();
    // An account of Cash with a bank account is what an ATM is.
    await pick('To Account *', 'Cash - Wallet');
    await type('Transfer').click();
    await type('ATM').click();
    await expect.element(to).toHaveTextContent('Cash - Wallet');
    // Two accounts of Cash.
    await pick('From Account *', 'Cash - Wallet');
    await type('ATM').click();
    await expect.element(to).toHaveTextContent('Select account...');
  });
});

describe('Transfer dialog Transfer by hand', () => {
  it('Transfer chosen for two currencies gives the recipient the currency of the sender', async () => {
    const { dialog, field, pick, type, save } = await open();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', /White/);
    await dialog.getByRole('button', { name: 'Edit' }).click();
    await pick('Received Currency *', /CZK/);
    await expect.element(type('FX')).toBeChecked();
    await type('Transfer').click();
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('EUR');
    // An account that takes any currency stays.
    expect(await save()).toMatchObject({ type: 'transfer', to_account_id: '2', received_currency: 'EUR' });
  });

  it('Transfer chosen for a To account in another currency clears that account', async () => {
    const { dialog, field, pick, type, save } = await open();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', 'Monobank - Koruna CZK');
    await expect.element(type('FX')).toBeChecked();
    await type('Transfer').click();
    const to = dialog.getByRole('region', { name: 'To · Recipient' }).getByRole('combobox', { name: 'Account *' });
    await expect.element(to).toHaveTextContent('Select account...');
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('EUR');
    await expect.element(field('combobox', 'Received Currency *')).toBeEnabled();
    expect(await save()).toMatchObject({ type: 'transfer', to_account_id: '', received_currency: 'EUR' });
  });
});

describe('Transfer dialog between the cards', () => {
  it('shows the rate of two currencies and turns it over, the difference of two amounts with its sign, and 1:1', async () => {
    const { dialog, pick, text } = await open();
    await expect.element(dialog.getByText('1:1 transfer')).toBeVisible();
    await text('Sent Amount *').fill('100');
    await dialog.getByRole('region', { name: 'To · Recipient' }).getByRole('button', { name: 'Edit' }).click();
    await text('Received Amount *').fill('95');
    await expect.element(dialog.getByText('Diff: -5.00 EUR')).toBeVisible();
    await text('Received Amount *').fill('102.5');
    await expect.element(dialog.getByText('Diff: +2.50 EUR')).toBeVisible();

    await pick('Received Currency *', /CZK/);
    await text('Received Amount *').fill('2500');
    const rate = dialog.getByRole('button', { name: 'Rate' });
    await expect.element(rate).toHaveTextContent('1 EUR = 25 CZK');
    await rate.click();
    await expect.element(rate).toHaveTextContent('1 CZK = 0.04 EUR');
  });

  it('Swap exchanges the two accounts, and a recipient that is as the sender goes on as the sender', async () => {
    const { dialog, pick, text, save } = await open();
    const card = dialog.getByRole('region', { name: 'To · Recipient' });
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', 'Cash - Wallet');
    await text('Sent Amount *').fill('100');
    await text('Sent Description').fill('Cash');
    await dialog.getByRole('button', { name: 'Swap' }).click();
    await expect.element(card.getByText('Received 100.00 EUR on 2025-03-10')).toBeVisible();
    await text('Sent Amount *').fill('120');
    await expect.element(card.getByText('Received 120.00 EUR on 2025-03-10')).toBeVisible();
    expect(await save()).toMatchObject({
      type: 'atm',
      from_account_id: '4',
      sent_amount: '120',
      sent_description: 'Cash',
      to_account_id: '1',
      received_amount: '120',
      received_description: 'Cash',
    });
  });

  it('Swap exchanges the two cards in Editing: the accounts, the amounts, the currencies, and the descriptions; the dates stay', async () => {
    const { dialog, pick, text, save } = await open();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', 'Monobank - Koruna CZK');
    await text('Sent Amount *').fill('100');
    await text('Sent Description').fill('Sold');
    await text('Received Amount *').fill('2500');
    await text('Received Description').fill('Bought');
    await text('Received Date *').fill('2025-03-12');
    await dialog.getByRole('button', { name: 'Swap' }).click();
    await expect.element(dialog.getByRole('button', { name: 'Rate' })).toHaveTextContent('1 CZK = 0.04 EUR');
    expect(await save()).toMatchObject({
      from_account_id: '3',
      sent_amount: '2500',
      sent_currency: 'CZK',
      sent_date: '2025-03-10',
      sent_description: 'Bought',
      to_account_id: '1',
      received_amount: '100',
      received_currency: 'EUR',
      received_date: '2025-03-12',
      received_description: 'Sold',
    });
  });
});

describe('Transfer dialog errors and Edit', () => {
  it('an issue of a field shows under that field, and an issue of the whole transfer in the message box', async () => {
    const errors = {
      fields: { from_account_id: 'From account is required', received_amount: 'Received amount is required' },
      message: 'An ATM transfer cannot have two bank accounts',
    };
    const { dialog, text, pick } = await open({ errors });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('An ATM transfer cannot have two bank accounts');
    await expect.element(dialog.getByText('From account is required')).toBeVisible();
    // The fields of the recipient open for the issue of one of them.
    await expect.element(dialog.getByText('Received amount is required')).toBeVisible();
    await expect.element(text('Received Amount *')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Sync' })).toBeVisible();
    // A field that changes loses its issue.
    await pick('From Account *', 'Monobank - Black');
    expect(dialog.getByText('From account is required').query()).toBeNull();
  });

  it('Edit opens with the sides and the values of the transfer, and keeps its type', async () => {
    const stored = {
      type: 'fx' as const,
      from_account_id: '1',
      sent_amount: '100',
      sent_description: 'Rent',
      to_account_id: '2',
      received_amount: '98',
      received_date: '2025-03-12',
    };
    const { dialog, text, type, save } = await open({ mode: 'edit', initial: stored });
    await expect.element(dialog.getByRole('radio', { name: 'Both sides' })).toBeChecked();
    await expect.element(type('FX')).toBeChecked();
    expect(dialog.getByText('Auto-detected').query()).toBeNull();
    await expect.element(dialog.getByText('Diff: -2.00 EUR')).toBeVisible();
    // What differs from what was sent was set, and does not follow it.
    await text('Sent Amount *').fill('120');
    await expect.element(text('Received Amount *')).toHaveValue('98');
    expect(await save()).toMatchObject({ ...stored, sent_amount: '120', received_description: '' });
  });

  it('a transfer with one side that gets its other side has it as the first one until it is changed', async () => {
    const { dialog, text } = await open({
      mode: 'edit',
      initial: {
        from_account_id: '1',
        sent_amount: '100',
        to_account_id: '',
        received_amount: '',
        received_currency: '',
        received_date: '',
      },
    });
    await expect.element(dialog.getByRole('radio', { name: 'Sent only' })).toBeChecked();
    await dialog.getByRole('radio', { name: 'Both sides' }).click();
    await expect
      .element(dialog.getByRole('region', { name: 'To · Recipient' }).getByText('Received 100.00 EUR on 2025-03-10'))
      .toBeVisible();
    await text('Sent Amount *').fill('150');
    await expect.element(dialog.getByText('Received 150.00 EUR on 2025-03-10')).toBeVisible();
  });

  it('Sent only changed to Received only has what was received as what was sent, in the currency of its account', async () => {
    const stored = { from_account_id: '1', sent_amount: '100', to_account_id: '', received_amount: '' };
    const blank = { received_currency: '', received_date: '' };
    const { dialog, save } = await open({ mode: 'edit', initial: { ...stored, ...blank } });
    await dialog.getByRole('radio', { name: 'Received only' }).click();
    expect(await save()).toMatchObject({
      sent_amount: '',
      received_amount: '100',
      received_currency: 'EUR',
      received_date: '2025-03-10',
    });
  });

  it('a value the type changes loses its issue', async () => {
    const errors = { fields: { received_date: 'Received date cannot be before the sent date' }, message: '' };
    const { dialog, type, pick } = await open({ errors });
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', /White/);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByText('Received date cannot be before the sent date')).toBeVisible();
    await type('ATM').click();
    expect(dialog.getByText('Received date cannot be before the sent date').query()).toBeNull();
  });

  it('while the transfer is saved, Sides, Type, and Edit take no click', async () => {
    const { dialog, type } = await open({ pending: true });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('radio', { name: 'Sent only' })).toBeDisabled();
    await expect.element(type('FX')).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Edit' })).toBeDisabled();
  });
});

describe('Transfer dialog: a crypto transfer', () => {
  /** The dialog with the accounts of the crypto exchanges, and its two cards. */
  async function openCrypto(props: Parameters<typeof open>[0] = {}) {
    const opened = await open({ accounts: CRYPTO_ACCOUNTS, ...props });
    const card = (side: 'from' | 'to') =>
      opened.dialog.getByRole('region', { name: side === 'from' ? 'From · Sender' : 'To · Recipient' });
    const account = async (side: 'from' | 'to', name: string | RegExp) => {
      await card(side).getByRole('combobox', { name: 'Account *' }).click();
      await opened.screen.getByRole('option', { name }).click();
    };
    const offered = async (side: 'from' | 'to') => {
      await card(side).getByRole('combobox', { name: 'Account *' }).click();
      const names = opened.screen
        .getByRole('option')
        .elements()
        .map((option) => option.getAttribute('aria-label') ?? option.textContent);
      await opened.dialog.getByRole('heading').first().click({ force: true });
      return names;
    };
    return { ...opened, card, account, offered };
  }

  it('Crypto is the last type, and no pair of accounts chooses it', async () => {
    const { dialog, type, account } = await openCrypto();
    const types = dialog
      .getByRole('group', { name: 'Type' })
      .getByRole('radio')
      .elements()
      .map((radio) => radio.textContent);
    expect(types).toEqual(['Transfer', 'ATM', 'FX', 'Crypto']);
    // Two accounts of a crypto exchange are a transfer as any other, until Crypto is chosen by hand.
    await account('from', /Black/);
    await account('to', /Euro/);
    await expect.element(type('Transfer')).toBeChecked();
    await expect.element(type('Crypto')).not.toBeChecked();
  });

  it('other types offer no crypto account; Crypto offers the accounts of crypto exchanges only', async () => {
    const { type, offered } = await openCrypto();
    expect((await offered('from')).some((name) => /Spot|Vault/.test(name ?? ''))).toBe(false);
    expect((await offered('from')).some((name) => /Black/.test(name ?? ''))).toBe(true);

    await type('Crypto').click();

    const names = await offered('from');
    expect(names.map((name) => /Euro|Spot|Vault/.test(name ?? ''))).toEqual([true, true, true]);
  });

  it('choosing Crypto sets Both sides, disables Sent only and Received only, and clears the accounts and the amounts', async () => {
    const { dialog, type, text, pick, card, save } = await openCrypto();
    await pick('From Account *', /Black/);
    await pick('To Account *', /White/);
    await text('Sent Amount *').fill('100');
    await dialog.getByRole('radio', { name: 'Sent only' }).click();

    await type('Crypto').click();

    await expect.element(dialog.getByRole('radio', { name: 'Both sides' })).toBeChecked();
    await expect.element(dialog.getByRole('radio', { name: 'Sent only' })).toBeDisabled();
    await expect.element(dialog.getByRole('radio', { name: 'Received only' })).toBeDisabled();
    for (const side of ['from', 'to'] as const) {
      await expect
        .element(card(side).getByRole('combobox', { name: 'Account *' }))
        .toHaveTextContent('Select account...');
      await expect.element(card(side).getByRole('textbox', { name: /Amount \*/ })).toHaveValue('');
    }
    // The recipient has fields of its own: what was bought is never what was paid.
    await expect.element(card('to').getByRole('textbox', { name: 'Received Amount *' })).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Edit' }).query()).toBeNull();
    expect(dialog.getByText('Auto-detected').query()).toBeNull();
    const saved = await save();
    expect(saved).toMatchObject({ type: 'crypto', from_account_id: '', to_account_id: '', sent_amount: '' });

    // Another type clears them again, and the sides can be chosen.
    await card('from').getByRole('combobox', { name: 'Account *' }).click();
    await dialog.getByRole('heading').first().click({ force: true });
    await type('Transfer').click();
    await expect.element(dialog.getByRole('radio', { name: 'Sent only' })).toBeEnabled();
  });

  it('the card of a crypto account has Quantity and Crypto; the card of an account of money keeps Amount and Currency', async () => {
    const { screen, type, card, account, save } = await openCrypto();
    await type('Crypto').click();
    await account('from', /Euro/);
    await account('to', /Spot/);

    await expect.element(card('from').getByRole('textbox', { name: 'Sent Amount *' })).toBeVisible();
    await expect.element(card('from').getByRole('combobox', { name: 'Currency *' })).toBeVisible();
    const quantity = card('to').getByRole('textbox', { name: 'Received Quantity *' });
    const crypto = card('to').getByRole('combobox', { name: 'Crypto *' });
    await expect.element(quantity).toBeVisible();
    expect(card('to').getByRole('combobox', { name: 'Currency *' }).query()).toBeNull();

    await crypto.click();
    const codes = screen
      .getByRole('option')
      .elements()
      .map((option) => option.textContent);
    expect(codes.map((code) => /^(BTC|USDT)/.exec(code ?? '')?.[1])).toEqual(['BTC', 'USDT']);
    await screen.getByRole('option', { name: /^USDT/ }).click();
    await card('from').getByRole('textbox', { name: 'Sent Amount *' }).fill('95.5');
    await quantity.fill('102.12345678');

    expect(await save()).toMatchObject({
      type: 'crypto',
      from_account_id: '5',
      sent_amount: '95.5',
      sent_currency: 'EUR',
      to_account_id: '6',
      received_amount: '102.12345678',
      received_currency: 'USDT',
    });
  });

  it('shows the rate of one unit of the crypto currency, whichever side it is on, and turns it over', async () => {
    const { dialog, type, card, account, screen } = await openCrypto();
    await type('Crypto').click();
    await account('from', /Euro/);
    await account('to', /Spot/);
    await card('to').getByRole('combobox', { name: 'Crypto *' }).click();
    await screen.getByRole('option', { name: /^USDT/ }).click();
    await card('from').getByRole('textbox', { name: 'Sent Amount *' }).fill('90');
    await card('to').getByRole('textbox', { name: 'Received Quantity *' }).fill('100');

    const rate = dialog.getByRole('button', { name: 'Rate' });
    await expect.element(rate).toHaveTextContent('1 USDT = 0.9 EUR');
    await rate.click();
    await expect.element(rate).toHaveTextContent('1 EUR = 1.111111 USDT');
  });

  it('shows no rate and no difference while a card has no currency', async () => {
    const { dialog, type, card, account } = await openCrypto();
    await type('Crypto').click();
    await account('from', /Euro/);
    await account('to', /Spot/);
    await card('from').getByRole('textbox', { name: 'Sent Amount *' }).fill('600');
    await card('to').getByRole('textbox', { name: 'Received Quantity *' }).fill('0.01');
    await expect.element(dialog.getByText('Crypto transfer')).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Rate' }).query()).toBeNull();
    expect(dialog.getByText(/Diff:/).query()).toBeNull();
  });

  it('Swap turns a purchase into a sale: each card keeps the currency of its account', async () => {
    const { dialog, type, card, account, screen, save } = await openCrypto();
    await type('Crypto').click();
    await account('from', /Euro/);
    await account('to', /Spot/);
    await card('to').getByRole('combobox', { name: 'Crypto *' }).click();
    await screen.getByRole('option', { name: /^BTC/ }).click();
    await card('from').getByRole('textbox', { name: 'Sent Amount *' }).fill('600');
    await card('to').getByRole('textbox', { name: 'Received Quantity *' }).fill('0.01');
    await dialog.getByRole('button', { name: 'Swap' }).click();
    await expect.element(card('from').getByRole('combobox', { name: 'Crypto *' })).toHaveTextContent('BTC');
    await expect.element(card('to').getByRole('combobox', { name: 'Currency *' })).toHaveTextContent('EUR');
    await expect.element(dialog.getByRole('button', { name: 'Rate' })).toHaveTextContent('1 BTC = 60,000 EUR');
    expect(await save()).toMatchObject({
      type: 'crypto',
      from_account_id: '6',
      sent_amount: '0.01',
      sent_currency: 'BTC',
      to_account_id: '5',
      received_amount: '600',
      received_currency: 'EUR',
    });
  });

  it('two crypto currencies show the rate of the one that was sent; one crypto currency shows the difference', async () => {
    const { dialog, type, card, account, screen } = await openCrypto();
    await type('Crypto').click();
    await account('from', /Spot/);
    await account('to', /Spot/);
    const choose = async (side: 'from' | 'to', code: RegExp) => {
      await card(side).getByRole('combobox', { name: 'Crypto *' }).click();
      await screen.getByRole('option', { name: code }).click();
    };
    await choose('from', /^BTC/);
    await choose('to', /^USDT/);
    await card('from').getByRole('textbox', { name: 'Sent Quantity *' }).fill('0.001');
    await card('to').getByRole('textbox', { name: 'Received Quantity *' }).fill('97');
    await expect.element(dialog.getByRole('button', { name: 'Rate' })).toHaveTextContent('1 BTC = 97,000 USDT');

    await account('to', /Vault/);
    await choose('to', /^BTC/);
    await card('to').getByRole('textbox', { name: 'Received Quantity *' }).fill('0.00099');
    await expect.element(dialog.getByText('Diff: -0.00001 BTC')).toBeVisible();
  });

  it('an issue of the pair shows under the account of the recipient', async () => {
    const message = 'Both accounts must be on the same crypto exchange';
    const { dialog, type, card, account } = await openCrypto({
      errors: { fields: { to_account_id: message }, message: null },
    });
    await type('Crypto').click();
    await account('from', /Euro/);
    await account('to', /Vault/);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(card('to').getByText(message)).toBeVisible();
  });

  it('Edit opens a crypto transfer with its type, its accounts, and its quantities, and keeps the type', async () => {
    const { type, card, account } = await openCrypto({
      mode: 'edit',
      initial: {
        type: 'crypto',
        from_account_id: '5',
        sent_amount: '95',
        sent_currency: 'EUR',
        to_account_id: '6',
        received_amount: '0.00123456',
        received_currency: 'BTC',
      },
    });
    await expect.element(type('Crypto')).toBeChecked();
    await expect.element(card('from').getByRole('combobox', { name: 'Account *' })).toHaveTextContent('Binance - Euro');
    await expect.element(card('to').getByRole('combobox', { name: 'Account *' })).toHaveTextContent('Binance - Spot');
    await expect.element(card('to').getByRole('textbox', { name: 'Received Quantity *' })).toHaveValue('0.00123456');
    await expect.element(card('to').getByRole('combobox', { name: 'Crypto *' })).toHaveTextContent('BTC');
    // Another account does not change the type, as it would for a transfer of money.
    await account('to', /Vault/);
    await expect.element(type('Crypto')).toBeChecked();
  });
});
