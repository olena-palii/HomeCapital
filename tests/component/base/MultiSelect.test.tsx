import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { Banknote, Building2 } from 'lucide-react';
import { MultiSelect } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

type Column = 'date' | 'amount' | 'description';

const options = [
  { value: 'date' as const, label: 'Date' },
  { value: 'amount' as const, label: 'Amount' },
  { value: 'description' as const, label: 'Description' },
];

/** MultiSelect with its own state, reporting every change to `onChange`. */
function Harness({ initial, onChange = vi.fn() }: { initial: Column[]; onChange?: (values: Column[]) => void }) {
  const [values, setValues] = useState(initial);
  return (
    <MultiSelect<Column>
      value={values}
      onChange={(vs) => {
        setValues(vs);
        onChange(vs);
      }}
      options={options}
      placeholder="Columns"
      allLabel="All columns"
    />
  );
}

describe('MultiSelect', () => {
  it('the trigger shows the all label, the placeholder, the one option label, or "{N} selected"', async () => {
    const all = await render(<Harness initial={['date', 'amount', 'description']} />);
    await expect.element(all.getByRole('button')).toHaveTextContent('All columns');
    await all.unmount();

    const none = await render(<Harness initial={[]} />);
    await expect.element(none.getByRole('button')).toHaveTextContent('Columns');
    await none.unmount();

    const one = await render(<Harness initial={['amount']} />);
    await expect.element(one.getByRole('button')).toHaveTextContent('Amount');
    await one.unmount();

    const several = await render(<Harness initial={['date', 'description']} />);
    await expect.element(several.getByRole('button')).toHaveTextContent('2 selected');
  });

  it('ticking options calls onChange with the values in option order, and the menu stays open', async () => {
    const onChange = vi.fn();
    const screen = await render(<Harness initial={['description']} onChange={onChange} />);

    await screen.getByRole('button').click();
    await screen.getByRole('menuitemcheckbox', { name: 'Date' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Description' }).click();

    expect(onChange.mock.calls).toEqual([[['date', 'description']], [['date']]]);
    await expect.element(screen.getByRole('menu')).toBeVisible();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Date' })).toBeChecked();
  });

  it('Select all selects every option, and again selects none', async () => {
    const onChange = vi.fn();
    const screen = await render(<Harness initial={['amount']} onChange={onChange} />);

    await screen.getByRole('button').click();
    await screen.getByRole('menuitemcheckbox', { name: 'Select all' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Select all' }).click();

    expect(onChange.mock.calls).toEqual([[['date', 'amount', 'description']], [[]]]);
  });

  it('Select all shows a dash while only some options are selected', async () => {
    const screen = await render(<Harness initial={['amount']} />);

    await screen.getByRole('button').click();

    await expect
      .element(screen.getByRole('menuitemcheckbox', { name: 'Select all' }))
      .toHaveAttribute('aria-checked', 'mixed');
  });

  it('without an all label the list has no Select all, and every option ticked shows "{N} selected"', async () => {
    const screen = await render(
      <MultiSelect<Column>
        value={['date', 'amount', 'description']}
        onChange={vi.fn()}
        options={options}
        placeholder="Columns"
      />,
    );

    await expect.element(screen.getByRole('button')).toHaveTextContent('3 selected');
    await screen.getByRole('button').click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Date' })).toBeVisible();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Select all' })).not.toBeInTheDocument();
  });

  it('the trigger keeps its width whichever options are ticked', async () => {
    const screen = await render(<Harness initial={['date', 'amount', 'description']} />);
    const trigger = screen.getByRole('button').element();
    const withAll = trigger.getBoundingClientRect().width;

    await screen.getByRole('button').click();
    await screen.getByRole('menuitemcheckbox', { name: 'Date' }).click();
    await expect.element(screen.getByRole('button', { includeHidden: true })).toHaveTextContent('2 selected');
    expect(trigger.getBoundingClientRect().width).toBe(withAll);

    await screen.getByRole('menuitemcheckbox', { name: 'Description' }).click();
    await expect.element(screen.getByRole('button', { includeHidden: true })).toHaveTextContent('Amount');
    expect(trigger.getBoundingClientRect().width).toBe(withAll);
  });

  it('an option may show an icon before its label and be emphasized on a surface-muted row', async () => {
    const screen = await render(
      <div>
        <MultiSelect
          value={[]}
          onChange={vi.fn()}
          options={[
            { value: '0', label: 'Cash', icon: Banknote, emphasized: true },
            { value: '1', label: 'Monobank', icon: Building2 },
          ]}
          placeholder="All institutions"
          allLabel="All institutions"
        />
        <span className="bg-surface-muted">muted</span>
      </div>,
    );
    await screen.getByRole('button', { name: 'All institutions' }).click();

    const cash = screen.getByRole('menuitemcheckbox', { name: 'Cash' }).element();
    const mono = screen.getByRole('menuitemcheckbox', { name: 'Monobank' }).element();
    const label = (item: Element) => [...item.querySelectorAll('svg')].pop()?.nextElementSibling?.textContent;
    expect(label(cash)).toBe('Cash');
    expect(label(mono)).toBe('Monobank');
    const muted = getComputedStyle(screen.getByText('muted').element()).backgroundColor;
    expect(getComputedStyle(cash).backgroundColor).toBe(muted);
    expect(getComputedStyle(mono).backgroundColor).not.toBe(muted);
  });

  it('the name of an account with a currency, a number, and Closed after it stays on one line of the list', async () => {
    const screen = await render(
      <MultiSelect
        value={[]}
        onChange={vi.fn()}
        options={[
          { value: 'short', label: 'Cash - Wallet' },
          { value: 'long', label: 'Interactive Brokers - Savings USD •• 1234', icon: Building2, description: 'Closed' },
        ]}
        placeholder="All accounts"
        allLabel="All accounts"
      />,
    );
    await page.viewport(1280, 800);
    await screen.getByRole('button').click();
    const height = (name: RegExp) =>
      screen.getByRole('menuitemcheckbox', { name }).element().getBoundingClientRect().height;
    await expect.element(screen.getByRole('menuitemcheckbox', { name: /Wallet/ })).toBeVisible();

    expect(height(/Savings/)).toBe(height(/Wallet/));
  });

  it('an option with its own content shows it in place of its icon and label, and keeps its label as its name', async () => {
    const screen = await render(
      <MultiSelect
        value={[]}
        onChange={vi.fn()}
        options={[
          {
            value: '1',
            label: 'Monobank - Black',
            icon: Building2,
            description: 'Closed',
            content: <b data-testid="own">Monobank Black</b>,
          },
        ]}
        placeholder="All accounts"
        allLabel="All accounts"
      />,
    );
    await screen.getByRole('button').click();

    const item = screen.getByRole('menuitemcheckbox', { name: 'Monobank - Black Closed' });
    await expect.element(item.getByTestId('own')).toBeVisible();
    // The box of the checkbox is the only icon left; Closed still follows.
    expect(item.element().querySelectorAll('svg').length).toBeLessThanOrEqual(1);
    expect(item.element().textContent).toBe('Monobank BlackClosed');
  });

  it('own content longer than the list is cut on one line and shown whole as text in a tooltip; shorter content has no tooltip', async () => {
    const long = 'Raiffeisen Bank Aval - Main Savings Account For Every Long Journey USD 9999';
    const screen = await render(
      <MultiSelect
        value={[]}
        onChange={vi.fn()}
        options={[
          { value: 'long', label: long, description: 'Closed', content: <span>{long} with its icons</span> },
          // Below the long one, whose tooltip opens above it.
          { value: 'short', label: 'Cash - Wallet', content: <span>Cash Wallet</span> },
        ]}
        placeholder="All accounts"
        allLabel="All accounts"
      />,
    );
    await page.viewport(1280, 800);
    await screen.getByRole('button').click();
    const item = (name: string) => screen.getByRole('menuitemcheckbox', { name });
    await expect.element(item('Cash - Wallet')).toBeVisible();
    const height = (name: string) => item(name).element().getBoundingClientRect().height;

    expect(height(`${long} Closed`)).toBe(height('Cash - Wallet'));
    await expect.element(item(`${long} Closed`).getByText('Closed')).toBeVisible();
    await item(`${long} Closed`).hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);

    await item('Cash - Wallet').getByText('Cash Wallet').hover();
    await expect.element(item('Cash - Wallet')).toHaveAttribute('data-highlighted');
    await expect.poll(() => screen.getByRole('tooltip').elements()).toHaveLength(0);
  });

  it('in a disabled fieldset the trigger is dimmed to 50% and does not open', async () => {
    const screen = await render(
      <fieldset disabled>
        <Harness initial={['date']} />
      </fieldset>,
    );
    const trigger = screen.getByRole('button', { name: 'Date' });

    await trigger.click({ force: true });

    expect(getComputedStyle(trigger.element()).opacity).toBe('0.5');
    expect(screen.getByRole('menuitemcheckbox').query()).toBeNull();
  });
});
