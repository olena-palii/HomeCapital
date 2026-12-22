import { describe, it, expect } from 'vitest';
import { WiseClient } from '@services/clients/banks/wise';

const token = process.env.WISE_TOKEN;

describe('Wise contract', () => {
  it.skipIf(!token)('the live profiles of a real token are read by WiseClient', async () => {
    const { name, accounts } = await new WiseClient().client({ owner: 'contract', token: token as string });
    expect(name).not.toBe('');
    expect(accounts.length).toBeGreaterThan(0);
    expect(accounts.every((account) => account.kind === 'multi' && account.currency === null)).toBe(true);
  });
});
