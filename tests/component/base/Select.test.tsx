import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Shield } from 'lucide-react';
import { Select } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

type Currency = 'EUR' | 'UAH' | 'USD';

const options = [
  { value: 'EUR' as const, label: 'Euro' },
  { value: 'UAH' as const, label: 'Hryvnia' },
  { value: 'USD' as const, label: 'Dollar', disabled: true },
];

function StatefulSelect({ initial, onChange }: { initial?: Currency; onChange: (value: Currency) => void }) {
  const [value, setValue] = useState<Currency | undefined>(initial);
  return (
    <Select<Currency>
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
      options={options}
      placeholder="Currency"
    />
  );
}

const openAgainFromTriggerFocusedByEsc = () => userEvent.keyboard('{Enter}');

describe('Select', () => {
  it('picking an option calls onChange with its value, and the trigger shows the picked label', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSelect initial="EUR" onChange={onChange} />);

    await screen.getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Hryvnia' }).click();

    expect(onChange).toHaveBeenCalledExactlyOnceWith('UAH');
    await expect.element(screen.getByRole('combobox')).toHaveTextContent('Hryvnia');
  });

  it('the chosen option is bold in the list, the others are not', async () => {
    const screen = await render(<StatefulSelect initial="EUR" onChange={vi.fn()} />);

    await screen.getByRole('combobox').click();

    const weight = (name: string) => getComputedStyle(screen.getByRole('option', { name }).element()).fontWeight;
    expect(weight('Euro')).toBe('700');
    expect(weight('Hryvnia')).toBe('400');
  });

  it('the trigger shows the placeholder while there is no value', async () => {
    const screen = await render(<StatefulSelect onChange={vi.fn()} />);

    await expect.element(screen.getByRole('combobox')).toHaveTextContent('Currency');
  });

  it('a disabled option cannot be picked', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSelect initial="EUR" onChange={onChange} />);

    await screen.getByRole('combobox').click();
    const dollar = screen.getByRole('option', { name: 'Dollar' });
    await expect.element(dollar).toHaveAttribute('aria-disabled', 'true');
    await dollar.click({ force: true });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('arrow keys and Enter pick an option, and Esc closes the list without a change', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSelect initial="EUR" onChange={onChange} />);

    await screen.getByRole('combobox').click();
    await expect.element(screen.getByRole('listbox')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    await openAgainFromTriggerFocusedByEsc();
    await expect.element(screen.getByRole('option', { name: 'Euro' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(screen.getByRole('option', { name: 'Hryvnia' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledExactlyOnceWith('UAH');
  });

  it('near the bottom of the window the list opens above the trigger', async () => {
    const screen = await render(
      <div style={{ position: 'fixed', bottom: 0 }}>
        <StatefulSelect initial="EUR" onChange={vi.fn()} />
      </div>,
    );

    const triggerMeasuredBeforeRadixHidesItFromAccessibilityTree = screen
      .getByRole('combobox')
      .element()
      .getBoundingClientRect();
    await screen.getByRole('combobox').click();
    await expect.element(screen.getByRole('listbox')).toBeVisible();

    const list = screen.getByRole('listbox').element().getBoundingClientRect();
    expect(list.bottom).toBeLessThanOrEqual(triggerMeasuredBeforeRadixHidesItFromAccessibilityTree.top);
  });

  it('the trigger keeps its width whichever option is picked', async () => {
    const screen = await render(<StatefulSelect initial="EUR" onChange={vi.fn()} />);
    const width = () => screen.getByRole('combobox').element().getBoundingClientRect().width;
    const withEuro = width();

    await screen.getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Hryvnia' }).click();

    await expect.element(screen.getByRole('combobox')).toHaveTextContent('Hryvnia');
    expect(width()).toBe(withEuro);
  });

  it('a label longer than 240px is cut in the trigger, shown whole in the list and in a tooltip', async () => {
    const long = 'Household goods, repairs, and everything else for the apartment';
    const screen = await render(
      <div className="p-16">
        <Select value="long" onChange={vi.fn()} options={[{ value: 'long', label: long }]} />
      </div>,
    );

    expect(screen.getByRole('combobox').element().getBoundingClientRect().width).toBe(240);
    await screen.getByRole('combobox').hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);

    await screen.getByRole('combobox').click();
    const option = screen.getByRole('option', { name: long }).element();
    expect(option.scrollWidth).toBeLessThanOrEqual(option.clientWidth);
  });

  it('a disabled option shows its hint in a tooltip on hover and cannot be chosen', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <Select<Currency>
        aria-label="Currency"
        value="EUR"
        onChange={onChange}
        options={[
          { value: 'EUR', label: 'EUR' },
          { value: 'USD', label: 'USD', disabled: true, hint: 'Exchange rates for USD are not downloaded yet.' },
        ]}
      />,
    );

    await screen.getByRole('combobox', { name: 'Currency' }).click();
    const dollar = screen.getByRole('option', { name: 'USD' });
    await dollar.hover();
    await expect
      .element(await shownTooltip(screen))
      .toHaveTextContent('Exchange rates for USD are not downloaded yet.');
    await dollar.click({ force: true });

    expect(onChange).not.toHaveBeenCalled();
    await expect.element(screen.getByRole('listbox')).toBeVisible();
  });

  it('with a label, required, and an error it is shown like the other fields and fills its place', async () => {
    const screen = await render(
      <div className="w-96">
        <Select
          label="Category"
          required
          error="This field is required"
          value={undefined}
          onChange={vi.fn()}
          options={options}
        />
      </div>,
    );
    const trigger = screen.getByRole('combobox', { name: 'Category *' });

    await expect.element(trigger).toHaveAttribute('aria-invalid', 'true');
    await expect.element(trigger).toHaveAccessibleDescription('This field is required');
    expect(getComputedStyle(trigger.element()).borderTopColor).toBe('rgb(200, 50, 44)');
    expect(trigger.element().getBoundingClientRect().width).toBe(384);
  });

  it('without a label it takes its name from aria-label, shows no label, and keeps its own width', async () => {
    const screen = await render(
      <div className="w-96">
        <Select aria-label="Currency" value="EUR" onChange={vi.fn()} options={options} />
      </div>,
    );
    const trigger = screen.getByRole('combobox', { name: 'Currency' }).element();

    expect(trigger.getBoundingClientRect().width).toBeLessThan(384);
    expect(trigger.parentElement!.textContent).not.toContain('Currency');
  });

  it('hovering an option highlights it with surface-subtle', async () => {
    const screen = await render(<Select aria-label="Currency" value="EUR" onChange={vi.fn()} options={options} />);
    await screen.getByRole('combobox', { name: 'Currency' }).click();

    const uah = screen.getByRole('option', { name: 'Hryvnia' });
    await uah.hover();

    await expect.element(uah).toHaveAttribute('data-highlighted', '');
    expect(getComputedStyle(uah.element()).backgroundColor).toBe('rgb(243, 244, 246)');
  });
});

describe('Select options with a description', () => {
  it('the list shows the description after the label; the option is named by its label, and the trigger shows the label only', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <Select
        aria-label="Asset class"
        value="bonds"
        onChange={onChange}
        options={[
          { value: 'bonds', label: 'Bonds', description: 'Fixed income' },
          { value: 'reit', label: 'REIT', description: 'Real estate' },
          { value: 'none', label: 'None' },
        ]}
      />,
    );
    const trigger = screen.getByRole('combobox', { name: 'Asset class' });
    await expect.element(trigger).toHaveTextContent('Bonds');
    expect(trigger.element().textContent).not.toContain('Fixed income');

    await trigger.click();

    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['BondsFixed income', 'REITReal estate', 'None']);
    await screen.getByRole('option', { name: 'REIT', exact: true }).click();
    expect(onChange).toHaveBeenCalledExactlyOnceWith('reit');
  });
});

describe('Select options with an icon', () => {
  it('the list shows the icon before the label of the option; an option without one has none', async () => {
    const screen = await render(
      <Select
        aria-label="Type"
        value="military"
        onChange={vi.fn()}
        options={[
          { value: 'military', label: 'Military', icon: Shield },
          { value: 'unknown', label: 'Unknown' },
        ]}
      />,
    );

    await screen.getByRole('combobox', { name: 'Type' }).click();

    const military = screen.getByRole('option', { name: 'Military' }).element();
    const icon = military.querySelector('svg')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(
      icon.compareDocumentPosition(military.querySelector('span')!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Unknown' }).element().querySelector('svg')).toBeNull();
  });
});

describe('Select without options', () => {
  it('opening it shows one muted row "No options", or the text it is given, that cannot be picked', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <div>
        <Select<Currency> aria-label="Plain" value={undefined} onChange={onChange} options={[]} placeholder="Pick" />
        <Select<Currency>
          aria-label="Named"
          value={undefined}
          onChange={onChange}
          options={[]}
          placeholder="Pick"
          emptyText="No categories"
        />
        <span className="text-text-muted">muted</span>
      </div>,
    );

    await screen.getByRole('combobox', { name: 'Plain' }).click();
    const empty = screen.getByText('No options');
    await expect.element(empty).toBeVisible();
    await empty.click();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('option').all()).toHaveLength(0);
    expect(getComputedStyle(empty.element()).color).toBe(getComputedStyle(screen.getByText('muted').element()).color);
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('combobox', { name: 'Named' }).click();
    await expect.element(screen.getByText('No categories')).toBeVisible();
  });
});
