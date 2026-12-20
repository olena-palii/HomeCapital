import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { TransactionRecordsSection } from '../../../src/components/data';

describe('TransactionRecordsSection reasons', () => {
  it('a linked total in the direction of the transaction is said without minus signs', async () => {
    const screen = await render(
      <TransactionRecordsSection
        status="pending"
        amount={-105}
        currency="EUR"
        linked={-100}
        remainder={-5}
        records={[]}
      />,
    );
    await expect.element(screen.getByText('Linked 100.00 of 105.00 EUR')).toBeVisible();
  });

  it('a linked total against the direction of the transaction keeps its sign, so the difference shows', async () => {
    const screen = await render(
      <TransactionRecordsSection
        status="pending"
        amount={-105}
        currency="EUR"
        linked={20}
        remainder={-125}
        records={[]}
      />,
    );
    await expect.element(screen.getByText('Linked 20.00 of -105.00 EUR')).toBeVisible();
  });

  it('a remainder under half a cent is no remainder', async () => {
    const screen = await render(
      <TransactionRecordsSection
        status="pending"
        amount={10}
        currency="EUR"
        linked={9.996}
        remainder={0.004}
        records={[]}
      />,
    );
    await expect.element(screen.getByText(/left$/)).not.toBeInTheDocument();
  });
});
