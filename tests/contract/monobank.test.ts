import { describe, it, expect } from 'vitest';
import { MonobankClient } from '@services/clients/banks/monobank';

const token = process.env.MONOBANK_TOKEN;

describe('Monobank contract', () => {
  it.skipIf(!token)('Monobank client-info of a real token is read by MonobankClient', async () => {
    const { name, accounts } = await new MonobankClient().client({ owner: 'contract', token: token as string });
    expect(name).not.toBe('');
    expect(accounts.length).toBeGreaterThan(0);
  });
});
