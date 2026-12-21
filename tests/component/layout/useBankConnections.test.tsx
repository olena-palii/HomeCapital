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
});
