import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { TopExpensesCard } from '../../../src/components/reports/TopExpensesCard';
import type { TopExpenseItem } from '../../../src/components/reports/TopExpensesCard';
import { shown } from '../wait';

const items: TopExpenseItem[] = [
  {
    id: 1,
    date: '2025-03-14',
    description: 'Annual laptop replacement and extended warranty coverage',
    category: 'Electronics',
    color: '#2563eb',
    originalAmount: 2200,
    originalCurrency: 'USD',
    amount: 2050.5,
  },
  {
    id: 2,
    date: '2025-02-01',
    description: null,
    category: 'Rent',
    color: '#dc2626',
    originalAmount: 1400,
    originalCurrency: 'EUR',
    amount: 1400,
  },
  {
    id: 3,
    date: '2025-01-19',
    description: '   ',
    category: 'Groceries',
    color: null,
    originalAmount: 185.4,
    originalCurrency: 'EUR',
    amount: 185.4,
  },
];

describe('TopExpensesCard', () => {
  it('renders EmptyState when items is empty, using custom emptyText when provided', async () => {
    const defaultScreen = await render(<TopExpensesCard items={[]} currency="EUR" currencySymbol="€" />);
    await expect.element(defaultScreen.getByText('No expenses in this period')).toBeVisible();

    const customScreen = await render(
      <TopExpensesCard items={[]} currency="EUR" currencySymbol="€" emptyText="Nothing spent yet" />,
    );
    await expect.element(customScreen.getByText('Nothing spent yet')).toBeVisible();
  });

  it('renders numbered rows, truncates long descriptions with tooltip, falls back to category, and shows foreign currency note', async () => {
    const screen = await render(<TopExpensesCard items={items} currency="EUR" currencySymbol="€" />);

    await expect.element(screen.getByText('1.')).toBeVisible();
    await expect.element(screen.getByText('2.')).toBeVisible();
    await expect.element(screen.getByText('3.')).toBeVisible();

    const truncated = 'Annual laptop replacement and ...';
    const truncatedNode = screen.getByText(truncated);
    await expect.element(truncatedNode).toBeVisible();
    await expect.element(screen.getByText('2,050.50 €')).toBeVisible();
    await expect.element(screen.getByText('2,200.00 USD')).toBeVisible();
    await expect.element(screen.getByText('2025-03-14')).toBeVisible();

    // Hovering the truncated description reveals the full description in a tooltip.
    await truncatedNode.hover();
    await expect
      .element(
        await shown(page.getByRole('tooltip', { name: 'Annual laptop replacement and extended warranty coverage' })),
      )
      .toBeVisible();

    // Null or blank descriptions fall back to category name; same-currency rows omit original amount note.
    expect(screen.getByText('Rent').elements()).toHaveLength(2);
    expect(screen.getByText('Groceries').elements()).toHaveLength(2);
    expect(screen.container.textContent).not.toContain('1,400.00 EUR');
    expect(screen.container.textContent).not.toContain('185.40 EUR');
  });
});
