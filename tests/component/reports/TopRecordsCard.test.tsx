import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { TopRecordsCard } from '../../../src/components/reports/TopRecordsCard';
import type { TopRecordItem } from '../../../src/components/reports/TopRecordsCard';
import { shown } from '../wait';

const items: TopRecordItem[] = [
  {
    key: 'incomes:1',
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
    key: 'dividends:2',
    id: 2,
    date: '2025-02-01',
    description: 'Quarterly dividend',
    category: 'Dividends',
    color: '#0891b2',
    originalAmount: 1400,
    originalCurrency: 'EUR',
    amount: 1400,
    mark: <span>VOO</span>,
  },
  {
    key: 'incomes:3',
    id: 3,
    date: '2025-01-19',
    description: '   ',
    category: 'Salary',
    color: null,
    originalAmount: 185.4,
    originalCurrency: 'EUR',
    amount: 185.4,
  },
];

describe('TopRecordsCard', () => {
  it('renders EmptyState when items is empty, using custom emptyText when provided', async () => {
    const defaultScreen = await render(<TopRecordsCard items={[]} currency="EUR" currencySymbol="€" />);
    await expect.element(defaultScreen.getByText('No records in this period')).toBeVisible();

    const customScreen = await render(
      <TopRecordsCard items={[]} currency="EUR" currencySymbol="€" emptyText="No incomes in this period" />,
    );
    await expect.element(customScreen.getByText('No incomes in this period')).toBeVisible();
  });

  it('renders numbered rows, optional mark, truncates long descriptions with tooltip, and shows foreign currency note', async () => {
    const screen = await render(<TopRecordsCard items={items} currency="EUR" currencySymbol="€" />);

    await expect.element(screen.getByText('1.')).toBeVisible();
    await expect.element(screen.getByText('2.')).toBeVisible();
    await expect.element(screen.getByText('3.')).toBeVisible();

    const truncated = 'Annual laptop replacement and ...';
    const truncatedNode = screen.getByText(truncated);
    await expect.element(truncatedNode).toBeVisible();
    await expect.element(screen.getByText('2,050.50 €')).toBeVisible();
    await expect.element(screen.getByText('2,200.00 USD')).toBeVisible();
    await expect.element(screen.getByText('2025-03-14')).toBeVisible();
    await expect.element(screen.getByText('VOO')).toBeVisible();

    await truncatedNode.hover();
    await expect
      .element(
        await shown(page.getByRole('tooltip', { name: 'Annual laptop replacement and extended warranty coverage' })),
      )
      .toBeVisible();

    expect(screen.getByText('Salary').elements()).toHaveLength(2);
    expect(screen.container.textContent).not.toContain('1,400.00 EUR');
    expect(screen.container.textContent).not.toContain('185.40 EUR');
  });
});
