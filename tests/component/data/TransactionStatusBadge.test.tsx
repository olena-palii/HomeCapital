import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { TransactionStatusBadge } from '../../../src/components/data';

describe('TransactionStatusBadge', () => {
  it('the status badge names Pending, Approved, and Ignored', async () => {
    const screen = await render(
      <>
        <TransactionStatusBadge status="pending" />
        <TransactionStatusBadge status="approved" variant="dot" />
        <TransactionStatusBadge status="ignored" />
      </>,
    );

    await expect.element(screen.getByText('Pending')).toBeVisible();
    await expect.element(screen.getByText('Approved')).toBeVisible();
    await expect.element(screen.getByText('Ignored')).toBeVisible();
  });
});
