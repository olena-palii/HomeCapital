import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { useBankConnections } from '../../../src/layout/useBankConnections';
import { installFakeApi } from '../fake-api';
import { connection } from '../settings/bank-props';

function ShowClients() {
  const { state } = useBankConnections();
  return <p>{`Clients: ${state?.connections.map((card) => card.client_name).join(', ')}`}</p>;
}

function ShowImportFrom() {
  const { importFromOf } = useBankConnections();
  const [day, setDay] = useState('');
  return <button onClick={() => void importFromOf('monobank', 9).then(setDay)}>{`From: ${day}`}</button>;
}

const stateOf = (client_name: string) => ({ unavailable: null, connections: [connection({ client_name })] });

describe('useBankConnections', () => {
  it('the page follows onBankSyncChanged', async () => {
    let client = 'Olena P.';
    const api = installFakeApi({
      bankConnections: { state: vi.fn(() => Promise.resolve(stateOf(client) as never)) },
      institutions: { choices: vi.fn(() => Promise.resolve([])) },
      accounts: { choices: vi.fn(() => Promise.resolve([])) },
    });
    await render(<ShowClients />);
    await expect.element(page.getByText('Clients: Olena P.')).toBeVisible();

    client = 'Ivan P.';
    api.emitBankSyncChanged();

    await expect.element(page.getByText('Clients: Ivan P.')).toBeVisible();
  });

  it('Import from of an account is asked from the service', async () => {
    const importFrom = vi.fn(() => Promise.resolve('2026-12-01'));
    installFakeApi({
      bankConnections: { state: vi.fn(() => Promise.resolve(stateOf('Olena P.') as never)), importFrom },
      institutions: { choices: vi.fn(() => Promise.resolve([])) },
      accounts: { choices: vi.fn(() => Promise.resolve([])) },
    });
    await render(<ShowImportFrom />);

    await page.getByRole('button').click();

    await expect.element(page.getByText('From: 2026-12-01')).toBeVisible();
    expect(importFrom).toHaveBeenCalledWith('monobank', 9);
  });

  it('a problem of a connect is named with the bank of the draft, not with Monobank', async () => {
    const problem = { kind: 'unreachable' as const, retry_at: null };
    installFakeApi({
      bankConnections: {
        state: vi.fn(() => Promise.resolve(stateOf('Olena P.') as never)),
        check: vi.fn(
          () => Promise.resolve({ ok: true, data: { draft: 'd-1', client_name: 'Olena', accounts: [] } }) as never,
        ),
        connect: vi.fn(() => Promise.resolve({ ok: false, issues: [{ message: 'unreachable', problem }] }) as never),
      },
      institutions: { choices: vi.fn(() => Promise.resolve([])) },
      accounts: { choices: vi.fn(() => Promise.resolve([])) },
    });
    function Connect() {
      const { onCheck, onConnect } = useBankConnections();
      const [text, setText] = useState('');
      const run = async () => {
        await onCheck('wise', 'token');
        setText((await onConnect('d-1', { institution_id: null, accounts: [] })) ?? '');
      };
      return <button onClick={() => void run()}>{`Result: ${text}`}</button>;
    }
    await render(<Connect />);

    await page.getByRole('button').click();

    await expect.element(page.getByText('Result: Wise does not answer. Try later')).toBeVisible();
  });
});
