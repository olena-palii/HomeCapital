import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from './helpers';

describe('CryptoCurrencyService: quantity', () => {
  it('is what was received on crypto accounts less what was sent from them, in every year', () => {
    const { services, euro, spot, wallet, quantities, transfer } = cryptoSetup();
    expect(quantities()).toEqual({ BTC: 0, USDT: 0 });
    // Bought 1,000 USDT last year, and 80.5 this year.
    transfer({ from: euro, sent: [900, 'EUR'], to: spot, received: [1000, 'USDT'], date: '2025-06-01' });
    transfer({ from: euro, sent: [75, 'EUR'], to: spot, received: [80.5, 'USDT'] });
    expect(quantities()).toEqual({ BTC: 0, USDT: 1080.5 });
    // Swapped 970 USDT for 0.01 BTC: one goes down, the other up.
    transfer({ from: spot, sent: [970, 'USDT'], to: spot, received: [0.01, 'BTC'] });
    expect(quantities()).toEqual({ BTC: 0.01, USDT: 110.5 });
    // Moved 0.01 BTC to a wallet that got 0.0099: the fee of the network is gone.
    transfer({ from: spot, sent: [0.01, 'BTC'], to: wallet, received: [0.0099, 'BTC'] });
    expect(quantities()).toEqual({ BTC: 0.0099, USDT: 110.5 });
    // Sold 110.5 USDT.
    transfer({ from: spot, sent: [110.5, 'USDT'], to: euro, received: [100, 'EUR'] });
    expect(quantities()).toEqual({ BTC: 0.0099, USDT: 0 });
    expect(services.cryptoCurrencies.list({ sortBy: 'quantity', sortOrder: 'desc' }).items.map((c) => c.code)).toEqual([
      'BTC',
      'USDT',
    ]);
  });

  it('with a year, is what the crypto accounts held at the end of that year', () => {
    const { euro, spot, quantities, transfer } = cryptoSetup();
    transfer({ from: euro, sent: [900, 'EUR'], to: spot, received: [1000, 'USDT'], date: '2024-06-01' });
    transfer({ from: spot, sent: [970, 'USDT'], to: spot, received: [0.01, 'BTC'], date: '2025-12-31' });
    transfer({ from: spot, sent: [30, 'USDT'], to: euro, received: [27, 'EUR'], date: '2026-01-01' });
    expect(quantities(2023)).toEqual({ BTC: 0, USDT: 0 });
    expect(quantities(2024)).toEqual({ BTC: 0, USDT: 1000 });
    expect(quantities(2025)).toEqual({ BTC: 0.01, USDT: 30 });
    expect(quantities(2026)).toEqual({ BTC: 0.01, USDT: 0 });
    expect(quantities()).toEqual({ BTC: 0.01, USDT: 0 });
  });

  it('with a year, each side counts by its own date', () => {
    const { services, euro, spot, wallet, quantities, transfer } = cryptoSetup();
    transfer({ from: euro, sent: [600, 'EUR'], to: spot, received: [0.01, 'BTC'], date: '2025-06-01' });
    // Sent before the end of the year, received after it.
    unwrap(
      services.transfers.create({
        type: 'crypto',
        from_account_id: spot.id,
        sent_date: '2025-12-30',
        sent_amount: 0.01,
        sent_currency: 'BTC',
        to_account_id: wallet.id,
        received_date: '2026-01-02',
        received_amount: 0.0099,
        received_currency: 'BTC',
      }),
    );
    expect(quantities(2025)).toMatchObject({ BTC: 0 });
    expect(quantities(2026)).toMatchObject({ BTC: 0.0099 });
  });

  it('with a year, sorts and pages by the quantity of that year', () => {
    const { services, euro, spot, transfer } = cryptoSetup();
    transfer({ from: euro, sent: [900, 'EUR'], to: spot, received: [1000, 'USDT'], date: '2024-06-01' });
    transfer({ from: spot, sent: [1000, 'USDT'], to: spot, received: [0.01, 'BTC'], date: '2025-06-01' });
    const sorted = (year: number, page = 1, size = 20) =>
      services.cryptoCurrencies
        .list({ year, sortBy: 'quantity', sortOrder: 'desc', page, size })
        .items.map((crypto) => crypto.code);
    expect(sorted(2024)).toEqual(['USDT', 'BTC']);
    expect(sorted(2025)).toEqual(['BTC', 'USDT']);
    expect(sorted(2024, 2, 1)).toEqual(['BTC']);
    expect(services.cryptoCurrencies.list({ year: 2024, page: 2, size: 1 })).toMatchObject({ total: 2, totalPages: 2 });
  });

  it('with a year, exports the quantity of that year, in its order', () => {
    const { services, euro, spot, transfer } = cryptoSetup();
    transfer({ from: euro, sent: [900, 'EUR'], to: spot, received: [1000, 'USDT'], date: '2024-06-01' });
    transfer({ from: spot, sent: [1000, 'USDT'], to: spot, received: [0.01, 'BTC'], date: '2025-06-01' });
    const exported = (selection: object) =>
      unwrap(services.cryptoCurrencies.export(selection as never, ['code', 'quantity'])).slice(1);
    expect(exported({ year: 2024 })).toEqual([
      ['BTC', '0'],
      ['USDT', '1000'],
    ]);
    expect(exported({ year: 2024, sortBy: 'quantity', sortOrder: 'desc' })).toEqual([
      ['USDT', '1000'],
      ['BTC', '0'],
    ]);
    expect(exported({})).toEqual([
      ['BTC', '0.01'],
      ['USDT', '0'],
    ]);
  });

  it('goes below zero when more was sent than received', () => {
    const { euro, spot, quantities, transfer } = cryptoSetup();
    transfer({ from: spot, sent: [50, 'USDT'], to: euro, received: [45, 'EUR'] });
    expect(quantities()).toEqual({ BTC: 0, USDT: -50 });
  });

  it('follows a change and a deletion of a transfer', () => {
    const { services, euro, spot, quantities, transfer } = cryptoSetup();
    const bought = transfer({ from: euro, sent: [90, 'EUR'], to: spot, received: [100, 'USDT'] });
    unwrap(services.transfers.update(bought.id, { received_amount: 99.12345678 }));
    expect(quantities()).toEqual({ BTC: 0, USDT: 99.12345678 });
    unwrap(services.transfers.delete(bought.id));
    expect(quantities()).toEqual({ BTC: 0, USDT: 0 });
  });
});
