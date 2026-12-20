import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { COLUMNS, addAccount, addRate, addTransfer, received, sent, setup } from './helpers';

describe('TransferService.export', () => {
  it('exports the type, the three parts of each account, the values of each side, and the converted amounts', () => {
    const { services, mono, wallet } = setup();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    const card = addAccount(services, { institution_id: mono.id, name: 'Dollar', account_number: '4711223344/2010' });
    addTransfer(services, {
      type: 'atm',
      ...sent(card.id, { sent_amount: 30, sent_currency: 'USD', sent_description: 'cash' }),
      ...received(wallet.id, { received_date: '2026-03-11', received_amount: 28, received_description: 'in hand' }),
    });
    addTransfer(services, received(card.id, { received_date: '2026-03-09' }));
    expect(unwrap(services.transfers.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      [
        ...['Atm', 'Monobank', 'Dollar', '4711223344/2010', '2026-03-10', '30', 'USD', 'cash'],
        ...['Cash', 'Wallet', '', '2026-03-11', '28', 'EUR', 'in hand'],
        ...['15', '28', 'EUR'],
      ],
      [
        ...['Transfer', '', '', '', '', '', '', ''],
        ...['Monobank', 'Dollar', '4711223344/2010', '2026-03-09', '100', 'EUR', ''],
        ...['', '100', 'EUR'],
      ],
    ]);
    const withoutCurrency = unwrap(services.transfers.export({}, ['sent_amount', 'sent_converted', 'currency']));
    const convertedColumnsEmpty = ['30', '', ''];
    expect(withoutCurrency[1]).toEqual(convertedColumnsEmpty);
  });

  it('a transfer is exported with type Transfer and Fx', () => {
    const { services, black, white } = setup();
    addTransfer(services, { type: 'transfer', ...sent(black.id, { sent_date: '2026-03-02' }) });
    addTransfer(services, { type: 'fx', ...received(white.id, { received_date: '2026-03-01' }) });
    const types = unwrap(services.transfers.export({ sortBy: 'type', sortOrder: 'asc' }, ['type'])).slice(1);
    expect(types).toEqual([['Fx'], ['Transfer']]);
  });

  it('sorted by a converted amount puts a side without one last, and without a currency falls back to the default sort', () => {
    const { services, black, white } = setup();
    addTransfer(services, sent(black.id, { sent_amount: 30 }));
    addTransfer(services, received(white.id, { received_amount: 40 }));
    addTransfer(services, sent(black.id, { sent_amount: 20 }));
    const amounts = (selection: object) =>
      unwrap(services.transfers.export(selection, ['sent_amount', 'received_amount']))
        .slice(1)
        .map((row) => row.join('/'));
    expect(amounts({ currency: 'EUR', sortBy: 'sent_converted', sortOrder: 'asc' })).toEqual(['20/', '30/', '/40']);
    expect(amounts({ currency: 'EUR', sortBy: 'sent_converted', sortOrder: 'desc' })).toEqual(['30/', '20/', '/40']);
    expect(amounts({ sortBy: 'sent_converted', sortOrder: 'asc' })).toEqual(['20/', '/40', '30/']);
  });
});
