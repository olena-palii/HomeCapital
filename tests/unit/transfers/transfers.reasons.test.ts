import { describe, expect, it, vi } from 'vitest';
import { unwrap } from '../helpers';
import { addTransfer, received, sent, setup } from './helpers';
import { linksSetup } from '../transaction-links/helpers';
import { HEADER, importInto, row } from '../transactions/helpers';

const CHANGED_AT = new Date('2027-03-01T10:00:00Z');

function at<T>(date: Date, run: () => T): T {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(date);
    return run();
  } finally {
    vi.useRealTimers();
  }
}

describe('TransferService reasons', () => {
  it('a change of a side alone still writes the row of the transfer, so updated_at carries the time of the change', () => {
    const { services, black } = setup();
    const transfer = addTransfer(services, sent(black.id));

    at(CHANGED_AT, () => unwrap(services.transfers.update(transfer.id, { sent_description: 'Rent' })));

    expect(services.transfers.get(transfer.id)?.updated_at).toBe(CHANGED_AT.getTime() / 1000);
  });

  it('a merge writes the kept transfer also when its type stays, so updated_at carries the time of the merge', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id));
    const incoming = addTransfer(services, received(white.id));

    const merged = at(CHANGED_AT, () => unwrap(services.transfers.merge(out.id, incoming.id)));

    expect(merged.type).toBe('transfer');
    expect(merged.updated_at).toBe(CHANGED_AT.getTime() / 1000);
  });

  it('a split writes the transfer that keeps the sent side, so its updated_at carries the time of the split', () => {
    const { services, black, white } = setup();
    const transfer = addTransfer(services, { ...sent(black.id), ...received(white.id) });

    const { from } = at(CHANGED_AT, () => unwrap(services.transfers.split(transfer.id)));

    expect(from.id).toBe(transfer.id);
    expect(from.updated_at).toBe(CHANGED_AT.getTime() / 1000);
  });

  it('a side made of a transaction dated tomorrow is created: its date is the date of the transaction, not checked against today', () => {
    const { services, mono, black, main } = linksSetup();
    importInto(services, mono.id, black.id, [
      HEADER,
      row({ date: '2026-03-16', bank_description: 'Ahead', original_amount: '-50' }),
    ]);
    const id = services.transactions.list({ size: 100 }).items.find((t) => t.bank_description === 'Ahead')!.id;
    const input = {
      ...sent(black.id, { sent_date: '2026-03-16', sent_amount: 50 }),
      ...received(main.id, { received_date: '2026-03-15', received_amount: 50 }),
    };

    expect(services.transfers.create({ ...input, sent_transaction_id: id }).ok).toBe(true);
    expect(services.transfers.create(input).ok).toBe(false);
  });
});
