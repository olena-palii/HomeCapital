import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { RecordTransactionSection } from '../../../src/components/data';

describe('RecordTransactionSection', () => {
  it('the Transaction section shows Bank Description, Counterparty, and the Operation Amount when there is one, and nothing for a record without a transaction', async () => {
    const onOpen = vi.fn();
    const transaction = {
      id: 9,
      bank_description: 'Card payment',
      bank_counterparty: 'Grocery Store',
      bank_original_amount: 45,
      bank_original_currency: 'EUR',
    };
    const screen = await render(<RecordTransactionSection transaction={transaction} onOpen={onOpen} />);

    const region = screen.getByRole('region', { name: 'Transaction' });
    const terms = [...region.element().querySelectorAll('dt, dd')].map((cell) => cell.textContent);
    expect(terms).toEqual([
      'Bank Description',
      'Card payment',
      'Counterparty',
      'Grocery Store',
      'Operation Amount',
      '45.00 EUR',
    ]);
    await region.getByRole('button', { name: 'Open transaction' }).click();
    expect(onOpen).toHaveBeenCalledWith(9);

    await screen.rerender(
      <RecordTransactionSection
        transaction={{ ...transaction, bank_original_amount: null, bank_original_currency: null }}
        onOpen={onOpen}
      />,
    );
    await expect.element(region.getByText('Operation Amount')).not.toBeInTheDocument();

    await screen.rerender(<RecordTransactionSection transaction={null} onOpen={onOpen} />);
    await expect.element(screen.getByRole('region', { name: 'Transaction' })).not.toBeInTheDocument();
  });
});
