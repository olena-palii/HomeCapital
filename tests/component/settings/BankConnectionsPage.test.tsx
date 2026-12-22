import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { BankConnectionsPage } from '../../../src/components/settings';
import { formatDate, formatDateTime } from '../../../src/format/formatters';
import { bankProps, connection } from './bank-props';

const card = () => page.getByRole('group', { name: 'Monobank' });

describe('BankConnectionsPage', () => {
  it('a card shows the client after the institution, the synced accounts and the last sync under them, and Connected', async () => {
    await render(<BankConnectionsPage {...bankProps()} />);

    const synced = formatDateTime(Date.parse('2026-12-21T12:05:00.000Z') / 1000);
    await expect.element(card().getByText('Monobank Olena P.')).toBeVisible();
    await expect.element(card().getByText(`3 of 4 accounts · synced ${synced}`, { exact: true })).toBeVisible();
    await expect.element(card().getByText('Connected')).toBeVisible();
    await expect.element(card().getByRole('button', { name: 'Sync' })).toBeEnabled();
  });

  it('a syncing card shows the account and under it the dates being read, and its Sync is disabled', async () => {
    const syncing = { account: 'black UAH •• 1234', from: '2026-11-01', to: '2026-12-02' };
    const state = { unavailable: null, connections: [connection({ syncing })] };
    await render(<BankConnectionsPage {...bankProps({ state })} />);

    const dates = `${formatDate('2026-11-01')} - ${formatDate('2026-12-02')}`;
    await expect.element(card().getByText('black UAH •• 1234', { exact: true })).toBeVisible();
    await expect.element(card().getByText(dates, { exact: true })).toBeVisible();
    await expect.element(card().getByRole('button', { name: 'Sync' })).toBeDisabled();
  });

  it('a card with a problem shows its text as a warning', async () => {
    const problem = { kind: 'token-missing' as const, retry_at: null };
    const state = { unavailable: null, connections: [connection({ problem })] };
    await render(<BankConnectionsPage {...bankProps({ state })} />);

    await expect
      .element(card().getByRole('status'))
      .toHaveTextContent('Token is missing on this computer. Enter it again');
    await expect.element(card().getByRole('button', { name: 'Sync' })).toBeDisabled();
  });

  it('the menu of a card offers Account mapping, Change token, and Disconnect, and Disconnect asks first', async () => {
    const onDisconnect = vi.fn();
    await render(<BankConnectionsPage {...bankProps({ onDisconnect })} />);

    await card().getByRole('button', { name: 'Actions of Monobank' }).click();
    for (const name of ['Account mapping', 'Change token', 'Disconnect'])
      await expect.element(page.getByRole('menuitem', { name })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Disconnect' }).click();

    const dialog = page.getByRole('dialog', { name: 'Disconnect Monobank?' });
    await expect.element(dialog.getByText('Imported transactions stay')).toBeVisible();
    expect(onDisconnect).not.toHaveBeenCalled();
    await dialog.getByRole('button', { name: 'Disconnect' }).click();
    expect(onDisconnect).toHaveBeenCalledWith(1);
  });

  it('Account mapping that cannot load its accounts says why', async () => {
    const onLoadAccounts = () => Promise.reject(new Error('Accounts cannot be read'));
    await render(<BankConnectionsPage {...bankProps({ onLoadAccounts })} />);

    await card().getByRole('button', { name: 'Actions of Monobank' }).click();
    await page.getByRole('menuitem', { name: 'Account mapping' }).click();

    await expect.element(page.getByRole('alert')).toHaveTextContent('Accounts cannot be read');
  });

  it('Sync of a card the bank asked to wait is enabled once the time comes', async () => {
    const problem = { kind: 'throttled' as const, retry_at: new Date(Date.now() + 400).toISOString() };
    const state = { unavailable: null, connections: [connection({ problem })] };
    await render(<BankConnectionsPage {...bankProps({ state })} />);

    await expect.element(card().getByRole('button', { name: 'Sync' })).toBeDisabled();
    await expect.element(card().getByRole('button', { name: 'Sync' })).toBeEnabled();
  });

  it('an unavailable page says why and disables Connect a bank', async () => {
    const state = { unavailable: 'demo' as const, connections: [] };
    await render(<BankConnectionsPage {...bankProps({ state })} />);

    await expect.element(page.getByText('Bank connections are off while the demo is open')).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Connect a bank' })).toBeDisabled();
  });

  it('a card with unread operations says how many could not be read, and Sync stays enabled', async () => {
    const state = { unavailable: null, connections: [connection({ unread: 3 })] };
    await render(<BankConnectionsPage {...bankProps({ state })} />);

    await expect
      .element(card().getByRole('status'))
      .toHaveTextContent('3 operations could not be read. Import a statement file to add them');
    await expect.element(card().getByRole('button', { name: 'Sync' })).toBeEnabled();
  });

  it('a card without unread operations shows no such line', async () => {
    await render(<BankConnectionsPage {...bankProps()} />);

    await expect.element(card().getByText('Connected')).toBeVisible();
    expect(card().getByText('could not be read', { exact: false }).elements()).toHaveLength(0);
  });
});
