import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { TotalBlock } from '../../../src/components/data/TotalBlock';
import type { TotalBlockProps } from '../../../src/components/data/TotalBlock';

const props: TotalBlockProps = {
  label: 'Total expenses',
  amount: 32919.92,
  currency: 'EUR',
  symbol: '€',
  count: 248,
  unconverted: 0,
};

describe('TotalBlock', () => {
  it('shows the label, the amount with the symbol of its currency, and the count of matching records', async () => {
    const screen = await render(<TotalBlock {...props} />);

    await expect.element(screen.getByText('Total expenses')).toBeVisible();
    await expect.element(screen.getByText('32,919.92 €')).toBeVisible();
    await expect.element(screen.getByText('248 matching records')).toBeVisible();
  });

  it('one matching record reads "1 matching record"', async () => {
    const screen = await render(<TotalBlock {...props} count={1} />);

    await expect.element(screen.getByText('1 matching record', { exact: true })).toBeVisible();
  });

  it('nothing matching shows "0.00 €" and "0 matching records"', async () => {
    const screen = await render(<TotalBlock {...props} amount={0} count={0} />);

    await expect.element(screen.getByText('0.00 €')).toBeVisible();
    await expect.element(screen.getByText('0 matching records')).toBeVisible();
  });

  it('the label and the scope line are in Caption style, text-muted; the amount is in Title style, heading', async () => {
    const screen = await render(
      <div>
        <TotalBlock {...props} />
        <span className="font-caption text-text-muted">caption</span>
        <span className="font-title text-heading">title</span>
      </div>,
    );
    const look = (text: string) => {
      const style = getComputedStyle(screen.getByText(text, { exact: true }).element());
      return [style.fontSize, style.fontWeight, style.color];
    };

    expect([look('Total expenses'), look('32,919.92 €'), look('248 matching records')]).toEqual([
      look('caption'),
      look('title'),
      look('caption'),
    ]);
  });

  it('is a surface-muted rounded card, with 12px / 16px padding and 4px between the lines', async () => {
    const screen = await render(
      <div className="flex flex-col">
        <TotalBlock {...props} />
        <span className="bg-surface-muted">muted</span>
      </div>,
    );
    const card = screen.getByText('Total expenses').element().parentElement!;
    const style = getComputedStyle(card);
    const line = (text: string) => screen.getByText(text).element().getBoundingClientRect();

    expect(style.backgroundColor).toBe(getComputedStyle(screen.getByText('muted').element()).backgroundColor);
    expect([style.borderRadius, style.paddingTop, style.paddingLeft]).toEqual(['8px', '12px', '16px']);
    expect(card.getBoundingClientRect().width).toBeLessThan(card.parentElement!.getBoundingClientRect().width);
    expect(line('32,919.92 €').top - line('Total expenses').bottom).toBe(4);
    expect(line('248 matching records').top - line('32,919.92 €').bottom).toBe(4);
  });

  it('keeps one width from "0.00 €" without the warning to "100,000,000.00 CHF" with it', async () => {
    const screen = await render(
      <div className="flex flex-col gap-2">
        <TotalBlock {...props} label="Small" amount={0} count={0} />
        <TotalBlock {...props} label="Large" amount={100_000_000} currency="CHF" symbol="CHF" unconverted={3} />
      </div>,
    );
    const width = (label: string) => screen.getByText(label).element().parentElement!.getBoundingClientRect().width;

    expect(width('Small')).toBe(width('Large'));
  });

  it('without unconverted records there is no warning icon', async () => {
    const screen = await render(<TotalBlock {...props} />);

    expect(screen.getByRole('img').all()).toHaveLength(0);
  });

  it('with unconverted records a warning icon in the warning color follows the amount on its line', async () => {
    const screen = await render(
      <div>
        <TotalBlock {...props} unconverted={3} />
        <span className="text-warning">warning</span>
      </div>,
    );
    const icon = screen.getByRole('img').element().getBoundingClientRect();
    const amount = screen.getByText('32,919.92 €').element().getBoundingClientRect();

    expect(getComputedStyle(screen.getByRole('img').element()).color).toBe(
      getComputedStyle(screen.getByText('warning').element()).color,
    );
    expect(icon.left - amount.right).toBe(8);
    expect(icon.top + icon.height / 2).toBeCloseTo(amount.top + amount.height / 2, 0);
  });

  it('the icon is an image named by the message', async () => {
    const screen = await render(<TotalBlock {...props} unconverted={3} />);

    await expect
      .element(screen.getByRole('img'))
      .toHaveAccessibleName('3 records could not be converted to EUR and are not included in the total.');
  });

  it('with the noun "balance" the scope line and the warning count balances', async () => {
    const screen = await render(<TotalBlock {...props} noun="balance" count={3} unconverted={1} />);

    await expect.element(screen.getByText('3 balances', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('img'))
      .toHaveAccessibleName('1 balance could not be converted to EUR and is not included in the total.');
  });

  it('for 1 record the message reads "1 record ... is not included"', async () => {
    const screen = await render(<TotalBlock {...props} unconverted={1} />);

    await expect
      .element(screen.getByRole('img'))
      .toHaveAccessibleName('1 record could not be converted to EUR and is not included in the total.');
  });

  it('hovering the icon shows a tooltip of one line: the message', async () => {
    const screen = await render(
      <div className="p-16">
        <TotalBlock {...props} unconverted={3} />
      </div>,
    );

    await screen.getByRole('img').hover();

    const tooltip = screen.getByRole('tooltip');
    await expect.element(tooltip).toBeVisible();
    expect(tooltip.element().textContent).toBe(
      '3 records could not be converted to EUR and are not included in the total.',
    );
  });

  it('the icon is in the Tab order, focusing it shows the tooltip, and it is not a button', async () => {
    const screen = await render(
      <div className="p-16">
        <button type="button">before</button>
        <TotalBlock {...props} unconverted={3} />
      </div>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'before' }));
    await userEvent.tab();

    await expect.element(screen.getByRole('img', { name: /could not be converted/ })).toHaveFocus();
    await expect.element(screen.getByRole('tooltip')).toBeVisible();
    expect(screen.getByRole('button', { name: /could not be converted/ }).all()).toHaveLength(0);
    expect(getComputedStyle(screen.getByRole('img').element()).cursor).toBe('auto');
  });

  it('new props update the amount, the count, the currency, and the warning together', async () => {
    const screen = await render(<TotalBlock {...props} />);

    await screen.rerender(<TotalBlock {...props} amount={1500} currency="USD" symbol="$" count={12} unconverted={2} />);
    await expect.element(screen.getByText('1,500.00 $')).toBeVisible();
    await expect.element(screen.getByText('12 matching records')).toBeVisible();
    await expect
      .element(screen.getByRole('img'))
      .toHaveAccessibleName('2 records could not be converted to USD and are not included in the total.');

    await screen.rerender(<TotalBlock {...props} amount={1500} currency="USD" symbol="$" count={12} unconverted={0} />);
    expect(screen.getByRole('img').all()).toHaveLength(0);
  });
});
