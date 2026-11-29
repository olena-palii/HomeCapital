import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import { RecordFees } from '../../../src/pages/fees/RecordFees';
import { installFakeApi } from '../fake-api';

type Fees = Awaited<ReturnType<Api['fees']['of']>>;

/** The answer of `fees.of` with one commission of this amount. */
const feesOf = (id: number, amount: number): Fees => ({
  ok: true,
  data: {
    items: [
      {
        kind: 'commission',
        id,
        date: '2025-03-10',
        original_amount: amount,
        original_currency: 'EUR',
        type: 'broker',
        description: null,
        follows: false,
        external: false,
      },
    ],
    percent: 1,
  },
});

/** The section of the record with this id. */
const section = (id: number) => <RecordFees table="investments" id={id} noun="investment" currency="EUR" />;

describe('RecordFees', () => {
  it('keeps the fees of the record before in place while those of the next record load', async () => {
    let answerSecond: (fees: Fees) => void = () => undefined;
    const of = vi.fn<Api['fees']['of']>((_table, id) =>
      id === 1 ? Promise.resolve(feesOf(11, 5)) : new Promise<Fees>((resolve) => (answerSecond = resolve)),
    );
    installFakeApi({ fees: { of } });
    const screen = await render(section(1));
    const fees = screen.getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByRole('listitem')).toHaveTextContent('CommissionBroker2025-03-105.00 EUR');
    const top = () =>
      fees.getByRole('button', { name: 'Commission', exact: true }).element().getBoundingClientRect().top;
    const before = top();

    await screen.rerender(section(2));
    await vi.waitFor(() => expect(of).toHaveBeenCalledTimes(2));

    // Nothing empties and nothing moves: the line stays, and the buttons stay where they were and enabled.
    expect(fees.getByRole('listitem').elements()).toHaveLength(1);
    await expect.element(fees.getByRole('listitem')).toHaveTextContent('CommissionBroker2025-03-105.00 EUR');
    expect(top()).toBe(before);
    await expect.element(fees.getByRole('button', { name: 'Commission', exact: true })).toBeEnabled();

    answerSecond(feesOf(22, 7));
    await expect.element(fees.getByRole('listitem')).toHaveTextContent('CommissionBroker2025-03-107.00 EUR');
    expect(top()).toBe(before);
  });

  it('removes nothing through a line of the record before while the fees of the next record load', async () => {
    const of = vi.fn<Api['fees']['of']>((_table, id) =>
      id === 1 ? Promise.resolve(feesOf(11, 5)) : new Promise<Fees>(() => undefined),
    );
    installFakeApi({ fees: { of } });
    const screen = await render(section(1));
    const fees = screen.getByRole('region', { name: 'Fees' });
    await expect.element(fees.getByRole('listitem')).toHaveTextContent('CommissionBroker2025-03-105.00 EUR');

    await screen.rerender(section(2));
    await vi.waitFor(() => expect(of).toHaveBeenCalledTimes(2));
    await fees.getByRole('button', { name: 'Remove Commission 5.00 EUR' }).click();

    expect(screen.getByRole('alertdialog').elements()).toHaveLength(0);
  });
});
