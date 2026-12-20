import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { SaveErrors } from '../../../src/components/data';
import { TransferDialog } from '../../../src/pages/transfers/TransferDialog';
import type { TransferValues } from '../../../src/pages/transfers/transfers';
import { ACCOUNTS_IN_CHOICES_ORDER_CASH_FIRST, CURRENCIES_NAMED_BY_CODE } from './transfer-fixtures';
import type { AccountChoice } from './transfer-fixtures';

const TYPES = [
  { value: 'transfer', label: 'Transfer' },
  { value: 'atm', label: 'ATM' },
  { value: 'fx', label: 'FX' },
] as const;

const ADD_OPENS_WITH_NOTHING_CHOSEN_IN_EUR_ON_DAY_PAGE_OPENED: TransferValues = {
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

async function open(
  props: {
    mode?: 'add' | 'edit';
    initial?: Partial<TransferValues>;
    errors?: SaveErrors | null;
    saveNeverAnswers?: boolean;
    accounts?: AccountChoice[];
  } = {},
) {
  const onSave = vi.fn<(values: TransferValues) => Promise<SaveErrors | null>>(() =>
    props.saveNeverAnswers ? new Promise(() => {}) : Promise.resolve(props.errors ?? null),
  );
  const mode = props.mode ?? 'add';
  const screen = await render(
    <TransferDialog
      mode={mode}
      initial={{ ...ADD_OPENS_WITH_NOTHING_CHOSEN_IN_EUR_ON_DAY_PAGE_OPENED, ...props.initial }}
      accounts={props.accounts ?? ACCOUNTS_IN_CHOICES_ORDER_CASH_FIRST}
      currencies={CURRENCIES_NAMED_BY_CODE}
      typeOptions={TYPES}
      onSave={onSave}
      onClose={() => {}}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: mode === 'add' ? 'Add Transfer' : 'Edit Transfer' });
  const field = (role: 'combobox' | 'textbox', nameWithSide: string) => {
    const [, side, rest] = /^(From|Sent|To|Received) (.*)$/.exec(nameWithSide) as unknown as [string, string, string];
    const card = side === 'From' || side === 'Sent' ? 'From · Sender' : 'To · Recipient';
    return dialog
      .getByRole('region', { name: card })
      .getByRole(role, { name: rest.startsWith('Amount') ? nameWithSide : rest });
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

  it('Sent only and Received only leave one card with its warning, the fields of the only side open with no Edit, and Save sends that side only', async () => {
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
  it('in Syncing the recipient is as the sender, with the amount standing out in the line; Edit gives it values of its own that do not follow the sender, and Sync makes it as the sender again', async () => {
    const { dialog, text } = await open();
    const card = dialog.getByRole('region', { name: 'To · Recipient' });
    await text('Sent Amount *').fill('500');
    await text('Sent Description').fill('Savings');
    await expect.element(card.getByText('Received 500.00 EUR on 2025-03-10')).toBeVisible();
    const amountInLine = card.getByText('500.00 EUR', { exact: true }).element();
    expect(amountInLine.tagName).toBe('STRONG');
    expect(text('Received Amount *').query()).toBeNull();

    await card.getByRole('button', { name: 'Edit' }).click();
    await expect.element(card.getByRole('button', { name: 'Sync' })).toBeVisible();
    await expect.element(text('Received Amount *')).toHaveValue('500');
    await expect.element(text('Received Description')).toHaveValue('Savings');
    await text('Received Amount *').fill('495');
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
  it('an account with a currency sets the currency of its card, which cannot be changed then, and two currencies make an FX with the recipient in Editing, received in an amount of its own', async () => {
    const { dialog, field, pick, text, type } = await open();
    await pick('To Account *', 'Monobank - Koruna CZK');
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('CZK');
    await expect.element(field('combobox', 'Received Currency *')).toBeDisabled();
    await expect.element(field('combobox', 'Sent Currency *')).toBeEnabled();
    await expect.element(type('FX')).toBeChecked();
    await expect.element(dialog.getByText('Auto-detected')).toBeVisible();
    await text('Sent Amount *').fill('100');
    await expect.element(text('Received Amount *')).toHaveValue('');
    await expect.element(dialog.getByRole('button', { name: 'Sync' })).toBeVisible();

    await pick('From Account *', 'Monobank - Koruna CZK');
    await expect.element(field('combobox', 'Sent Currency *')).toHaveTextContent('CZK');
    await expect.element(type('Transfer')).toBeChecked();
  });

  it('an account of Cash with another account makes an ATM, received the day it was sent; a type chosen by hand stays until an account or a currency changes', async () => {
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

  it('FX chosen for two currencies changes nothing, also on an ATM of Cash and a bank account in another currency', async () => {
    const { field, pick, type } = await open();
    await pick('From Account *', 'Cash - Wallet');
    await pick('To Account *', 'Monobank - Koruna CZK');
    await expect.element(type('ATM')).toBeChecked();
    await type('FX').click();
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('CZK');
    await expect.element(field('combobox', 'Received Currency *')).toBeDisabled();
  });
});

describe('Transfer dialog ATM by hand', () => {
  const openAtm = async () => {
    const opened = await open();
    const to = opened.dialog
      .getByRole('region', { name: 'To · Recipient' })
      .getByRole('combobox', { name: 'Account *' });
    return { ...opened, to };
  };

  it('ATM chosen for two bank accounts clears the To account', async () => {
    const { pick, type, to } = await openAtm();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', /White/);
    await type('ATM').click();
    await expect.element(to).toHaveTextContent('Select account...');
    await expect.element(type('ATM')).toBeChecked();
  });

  it('ATM chosen for an account of Cash and a bank account keeps the To account', async () => {
    const { pick, type, to } = await openAtm();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', 'Cash - Wallet');
    await type('Transfer').click();
    await type('ATM').click();
    await expect.element(to).toHaveTextContent('Cash - Wallet');
  });

  it('ATM chosen for two accounts of Cash clears the To account', async () => {
    const { pick, type, to } = await openAtm();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', 'Cash - Wallet');
    await pick('From Account *', 'Cash - Wallet');
    await type('ATM').click();
    await expect.element(to).toHaveTextContent('Select account...');
  });
});

describe('Transfer dialog Transfer by hand', () => {
  it('Transfer chosen for two currencies gives the recipient the currency of the sender, and keeps a To account that takes any currency', async () => {
    const { dialog, field, pick, type, save } = await open();
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', /White/);
    await dialog.getByRole('button', { name: 'Edit' }).click();
    await pick('Received Currency *', /CZK/);
    await expect.element(type('FX')).toBeChecked();
    await type('Transfer').click();
    await expect.element(field('combobox', 'Received Currency *')).toHaveTextContent('EUR');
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
  it('an issue of a field shows under that field, and an issue of the whole transfer in the message box; the fields of the recipient open for the issue of one of them, and a field that changes loses its issue', async () => {
    const errors = {
      fields: { from_account_id: 'From account is required', received_amount: 'Received amount is required' },
      message: 'An ATM transfer cannot have two bank accounts',
    };
    const { dialog, text, pick } = await open({ errors });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('An ATM transfer cannot have two bank accounts');
    await expect.element(dialog.getByText('From account is required')).toBeVisible();
    await expect.element(dialog.getByText('Received amount is required')).toBeVisible();
    await expect.element(text('Received Amount *')).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Sync' })).toBeVisible();
    await pick('From Account *', 'Monobank - Black');
    expect(dialog.getByText('From account is required').query()).toBeNull();
  });

  it('Edit opens with the sides and the values of the transfer, and keeps its type; a received amount that differs from what was sent does not follow it', async () => {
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
    const errors = {
      fields: { received_date: 'Received date cannot be more than 1 day before the sent date' },
      message: '',
    };
    const { dialog, type, pick } = await open({ errors });
    await pick('From Account *', 'Monobank - Black');
    await pick('To Account *', /White/);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect
      .element(dialog.getByText('Received date cannot be more than 1 day before the sent date'))
      .toBeVisible();
    await type('ATM').click();
    expect(dialog.getByText('Received date cannot be more than 1 day before the sent date').query()).toBeNull();
  });

  it('while the transfer is saved, Sides, Type, and Edit take no click', async () => {
    const { dialog, type } = await open({ saveNeverAnswers: true });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('radio', { name: 'Sent only' })).toBeDisabled();
    await expect.element(type('FX')).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Edit' })).toBeDisabled();
  });
});
