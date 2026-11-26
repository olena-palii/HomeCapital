import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { TotalCard, type TotalCardProps } from '../../../src/components/reports/TotalCard';
import { shownTooltip } from '../tooltip';

const baseProps: TotalCardProps = {
  title: 'Total Expenses',
  amount: 32919.92,
  currencySymbol: '€',
  count: 248,
  currency: 'EUR',
  unconverted: 0,
};

describe('TotalCard', () => {
  it('shows the title, the amount with currency symbol, and the count', async () => {
    const screen = await render(<TotalCard {...baseProps} />);

    await expect.element(screen.getByText('Total Expenses')).toBeVisible();
    await expect.element(screen.getByText('32,919.92 €')).toBeVisible();
    await expect.element(screen.getByText('248 records')).toBeVisible();
  });

  it('one record reads "1 record" and zero reads "0.00 €" and "0 records"', async () => {
    const screen = await render(<TotalCard {...baseProps} count={1} />);
    await expect.element(screen.getByText('1 record', { exact: true })).toBeVisible();

    await screen.rerender(<TotalCard {...baseProps} amount={0} count={0} />);
    await expect.element(screen.getByText('0.00 €')).toBeVisible();
    await expect.element(screen.getByText('0 records')).toBeVisible();
  });

  it('with unconverted records, shows a warning icon with accessible message and tooltip on hover or focus', async () => {
    const screen = await render(
      <div className="p-16">
        <button type="button">before</button>
        <TotalCard {...baseProps} unconverted={3} />
      </div>,
    );

    const icon = screen.getByRole('img');
    await expect
      .element(icon)
      .toHaveAccessibleName('3 records could not be converted to EUR and are not included in the total.');

    await icon.hover();
    await expect
      .element(await shownTooltip(screen))
      .toHaveTextContent('3 records could not be converted to EUR and are not included in the total.');

    await userEvent.click(screen.getByRole('button', { name: 'before' }));
    await userEvent.tab();
    await expect.element(icon).toHaveFocus();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect(screen.getByRole('button', { name: /could not be converted/ }).all()).toHaveLength(0);
  });

  it('uses singular/plural noun for count and unconverted warning', async () => {
    const screen = await render(
      <TotalCard {...baseProps} title="Total Balances" noun="balance" count={3} unconverted={1} />,
    );

    await expect.element(screen.getByText('Total Balances')).toBeVisible();
    await expect.element(screen.getByText('3 balances', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('img'))
      .toHaveAccessibleName('1 balance could not be converted to EUR and is not included in the total.');
  });

  it('keeps one width when standalone with className="min-w-80 self-start" from 0.00 € to large unconverted totals', async () => {
    const screen = await render(
      <div className="flex flex-col gap-2">
        <TotalCard {...baseProps} title="Small" amount={0} count={0} className="min-w-80 self-start" />
        <TotalCard
          {...baseProps}
          title="Large"
          amount={100_000_000}
          currency="CHF"
          currencySymbol="CHF"
          unconverted={3}
          className="min-w-80 self-start"
        />
      </div>,
    );
    const width = (title: string) =>
      screen.getByText(title).element().parentElement!.parentElement!.getBoundingClientRect().width;

    expect(width('Small')).toBe(width('Large'));
  });

  it('places the count at top-right and renders the footer below the amount when provided', async () => {
    const screen = await render(<TotalCard {...baseProps} footer="2025 · EUR · Table in converted currency" />);

    const title = screen.getByText('Total Expenses').element().getBoundingClientRect();
    const count = screen.getByText('248 records').element().getBoundingClientRect();
    const amount = screen.getByText('32,919.92 €').element().getBoundingClientRect();
    const footer = screen.getByText('2025 · EUR · Table in converted currency').element().getBoundingClientRect();
    expect(Math.abs(count.top - title.top)).toBeLessThanOrEqual(2);
    expect(count.left).toBeGreaterThan(title.right);
    expect(footer.top).toBeGreaterThan(amount.bottom);
  });
});
