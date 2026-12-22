import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { ConnectBankDialog } from '../../../src/components/settings';
import type { BankConnectionsProps } from '../../../src/components/settings';
import { offer } from './bank-props';

const dialog = () => page.getByRole('dialog', { name: 'Connect a bank' });
const row = (name: string) => dialog().getByRole('group', { name });

const offers = [
  offer({ suggested_account_id: 9, suggested_from: '2026-12-06' }),
  offer({ provider_account_id: 'jar', kind: 'jar', label: 'Car' }),
  offer({ provider_account_id: 'odd', label: 'white', currency: null }),
];

const checked = () =>
  Promise.resolve({ ok: true as const, draft: { draft: 'd-1', client_name: 'Olena P.', accounts: offers } });

async function open(props: Partial<BankConnectionsProps> = {}) {
  const given = {
    institutions: [{ id: 5, name: 'Monobank' }],
    accounts: [{ id: 9, name: 'Black', institution_id: 5, currency: 'UAH' }],
    onCheck: vi.fn(checked),
    onConnect: vi.fn(() => Promise.resolve(null)),
    importFromOf: vi.fn(() => Promise.resolve('2026-11-20')),
    onClose: vi.fn(),
    ...props,
  };
  const screen = await render(<ConnectBankDialog {...given} />);
  return { ...given, given, rerender: screen.rerender };
}

async function check() {
  await dialog().getByLabelText('Token').fill('secret-token');
  await dialog().getByRole('button', { name: 'Check' }).click();
}

describe('ConnectBankDialog', () => {
  it('opens with the bank as the first field and the place of its token under it', async () => {
    await open();

    await expect.element(dialog().getByRole('combobox', { name: 'Bank' })).toHaveTextContent('Monobank');
    await expect.element(dialog().getByText('https://api.monobank.ua/')).toBeVisible();
  });

  it('a chosen account without an IBAN is told the IBAN it gets, and one with another IBAN is warned about', async () => {
    const iban = 'UA213223130000026007233566001';
    const other = 'UA903052992990004149123456789';
    const draft = { draft: 'd-1', client_name: 'Olena P.', accounts: [offer({ suggested_account_id: 9, iban })] };
    const account = { id: 9, name: 'Black', institution_id: 5, currency: 'UAH' };
    const view = await open({ onCheck: () => Promise.resolve({ ok: true, draft }), accounts: [account] });
    await check();

    await expect.element(dialog().getByText(`IBAN ${iban} will be saved to Black`)).toBeVisible();

    await view.rerender(<ConnectBankDialog {...view.given} accounts={[{ ...account, iban: other }]} />);

    const warning = 'Black has another IBAN. Check that this is the same account';
    await expect.element(dialog().getByText(warning)).toBeVisible();
  });

  it('Check with a refused token shows the reason under the field and stays on the step', async () => {
    await open({
      onCheck: () => Promise.resolve({ ok: false, refusal: 'Token is not accepted. Change the token' }),
    });

    await check();

    await expect.element(dialog().getByText('Token is not accepted. Change the token')).toBeVisible();
    await expect.element(dialog().getByLabelText('Token')).toHaveAttribute('aria-invalid', 'true');
  });

  it('after Check lists the accounts with the suggested account and Import from, a jar at Do not sync', async () => {
    await open();

    await check();

    const black = row('black UAH •• 1234');
    await expect.element(black.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Black');
    await expect.element(black.getByRole('textbox', { name: 'Import from' })).toHaveValue('2026-12-06');
    await expect.element(row('Car').getByRole('combobox', { name: 'Account' })).toHaveTextContent('Do not sync');
    await expect.element(dialog().getByRole('combobox', { name: 'Institution' })).toHaveTextContent('Monobank');
    await expect
      .element(dialog().getByText('A first import takes about a minute per account and month.'))
      .toBeVisible();
  });

  it('an account in a currency the app does not have is disabled', async () => {
    await open();

    await check();

    const white = row('white');
    await expect.element(white.getByText('Currency is not supported')).toBeVisible();
    await expect.element(white.getByRole('combobox', { name: 'Account' })).toBeDisabled();
    await expect.element(white.getByRole('textbox', { name: 'Import from' })).toBeDisabled();
  });

  it('Connect sends the draft, the institution, and the mapping, and never the token', async () => {
    const { onConnect, onClose } = await open();

    await check();
    await dialog().getByRole('button', { name: 'Connect' }).click();

    expect(onConnect).toHaveBeenCalledWith('d-1', {
      institution_id: 5,
      accounts: [
        { provider_account_id: 'uah', account_id: 9, sync_from: '2026-12-06' },
        { provider_account_id: 'jar', account_id: null, sync_from: '2026-11-20' },
      ],
    });
    expect(JSON.stringify((onConnect as ReturnType<typeof vi.fn>).mock.calls)).not.toContain('secret-token');
    await expect.poll(() => (onClose as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
  });

  it('offers Wise, and with it the token field and the link of Wise', async () => {
    await open();

    await dialog().getByRole('combobox', { name: 'Bank' }).click();
    await page.getByRole('option', { name: 'Wise' }).click();

    await expect.element(dialog().getByRole('combobox', { name: 'Bank' })).toHaveTextContent('Wise');
    await expect
      .element(dialog().getByText('https://wise.com/your-account/integrations-and-tools/api-tokens'))
      .toBeVisible();
    await expect.element(dialog().getByLabelText('Token')).toBeVisible();
  });

  it('the Account choices of a multi bank account are the accounts without a currency', async () => {
    const personal = offer({
      provider_account_id: '1001',
      kind: 'multi',
      label: 'Personal',
      currency: null,
      suggested_account_id: 10,
    });
    const draft = { draft: 'd-2', client_name: 'Olena Test', accounts: [personal] };
    await open({
      institutions: [{ id: 6, name: 'Wise' }],
      accounts: [
        { id: 9, name: 'Euro', institution_id: 6, currency: 'EUR' },
        { id: 10, name: 'Multi', institution_id: 6, currency: null },
      ],
      onCheck: () => Promise.resolve({ ok: true, draft }),
    });
    await dialog().getByRole('combobox', { name: 'Bank' }).click();
    await page.getByRole('option', { name: 'Wise' }).click();
    await check();

    const account = row('Personal').getByRole('combobox', { name: 'Account' });
    await expect.element(account).toBeEnabled();
    await expect.element(account).toHaveTextContent('Multi');
    await account.click();
    await expect.element(page.getByRole('option', { name: 'Multi' })).toBeVisible();
    expect(page.getByRole('option', { name: 'Euro' }).elements()).toHaveLength(0);
    await expect.element(page.getByRole('option', { name: 'New account' })).toBeVisible();
  });
});
