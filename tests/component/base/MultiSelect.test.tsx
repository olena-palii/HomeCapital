import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Banknote, Building2 } from 'lucide-react';
import { MultiSelect } from '../../../src/components/base';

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
