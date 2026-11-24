import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { QuadrantMatrix } from '../../../src/components/reports/QuadrantMatrix';
import type { QuadrantCardData } from '../../../src/components/reports/QuadrantMatrix';

const quadrants: QuadrantCardData[] = [
  {
    key: 'fixed_essentials',
    title: 'Fixed Essentials',
    subtitle: 'Mandatory & Regular',
    description: 'Monthly bills and housing',
    color: '#2563eb',
    mandatory: true,
    regular: true,
    total: 12000,
    share: 50,
    monthlyAverage: 1000,
    subscription: 1200,
    subscriptionShare: 10,
    topCategories: [
      { categoryId: 1, name: 'Rent', amount: 8400 },
      { categoryId: 2, name: 'Utilities', amount: 2400 },
      { categoryId: 3, name: 'Internet', amount: 600 },
      { categoryId: 4, name: 'Phone', amount: 600 },
    ],
  },
  {
    key: 'irregular_essentials',
    title: 'Irregular Essentials',
    subtitle: 'Mandatory & One-off',
    description: 'Medical and urgent repairs',
    color: '#d97706',
    mandatory: true,
    regular: false,
    total: 4800,
    share: 20,
    monthlyAverage: 400,
    subscription: 0,
    subscriptionShare: 0,
    topCategories: [{ categoryId: 5, name: 'Healthcare', amount: 3000 }],
  },
  {
    key: 'recurring_lifestyle',
    title: 'Recurring Lifestyle',
    subtitle: 'Optional & Regular',
    description: 'Subscriptions and fitness',
    color: '#db2777',
    mandatory: false,
    regular: true,
    total: 3600,
    share: 15,
    monthlyAverage: 300,
    subscription: 2400,
    subscriptionShare: 66.7,
    topCategories: [],
  },
  {
    key: 'one_off_discretionary',
    title: 'One-off Discretionary',
    subtitle: 'Optional & One-off',
    description: 'Travel and gifts',
    color: '#16a34a',
    mandatory: false,
    regular: false,
    total: 3600,
    share: 15,
    monthlyAverage: 300,
    subscription: 0,
    subscriptionShare: 0,
    topCategories: [{ categoryId: 6, name: 'Travel', amount: 2500 }],
  },
];

describe('QuadrantMatrix', () => {
  it('renders all four quadrant cards with totals, shares, proportional bars, subs pills, and top 3 category chips', async () => {
    const screen = await render(<QuadrantMatrix quadrants={quadrants} currencySymbol="€" />);

    await expect.element(screen.getByText('Fixed Essentials')).toBeVisible();
    await expect.element(screen.getByText('Mandatory & Regular · Monthly bills and housing')).toBeVisible();
    await expect.element(screen.getByText('50.0%')).toBeVisible();
    await expect.element(screen.getByText('12,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('≈ 1k €/mo')).toBeVisible();
    await expect.element(screen.getByText('Subs: 1.2k € (10.0%)')).toBeVisible();
    await expect.element(screen.getByText('Subs: 2.4k € (66.7%)')).toBeVisible();

    await expect.element(screen.getByText('Rent: 8.4k €')).toBeVisible();
    await expect.element(screen.getByText('Utilities: 2.4k €')).toBeVisible();
    await expect.element(screen.getByText('Internet: 600 €')).toBeVisible();
    expect(screen.container.textContent).not.toContain('Phone: 600 €');

    const squares = [...screen.container.querySelectorAll<HTMLElement>('[data-square]')];
    expect(squares.map((sq) => getComputedStyle(sq).backgroundColor)).toEqual([
      'rgb(37, 99, 235)',
      'rgb(217, 119, 6)',
      'rgb(219, 39, 119)',
      'rgb(22, 163, 74)',
    ]);
  });

  it('omits View in Data → Expenses buttons when onOpenQuadrant is not provided and invokes it with flags when clicked', async () => {
    const screenWithout = await render(<QuadrantMatrix quadrants={quadrants} currencySymbol="€" />);
    expect(screenWithout.getByRole('button', { name: 'View in Data → Expenses' }).elements()).toHaveLength(0);

    const onOpenQuadrant = vi.fn();
    const screenWith = await render(
      <QuadrantMatrix quadrants={quadrants} currencySymbol="€" onOpenQuadrant={onOpenQuadrant} />,
    );

    const buttons = screenWith.getByRole('button', { name: 'View in Data → Expenses' }).elements();
    expect(buttons).toHaveLength(4);

    await screenWith.getByRole('button', { name: 'View in Data → Expenses' }).nth(1).click();
    expect(onOpenQuadrant).toHaveBeenCalledWith(true, false);

    await screenWith.getByRole('button', { name: 'View in Data → Expenses' }).nth(3).click();
    expect(onOpenQuadrant).toHaveBeenCalledWith(false, false);
  });
});
