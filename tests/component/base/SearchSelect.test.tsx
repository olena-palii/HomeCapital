import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Banknote, Building2 } from 'lucide-react';
import { SearchSelect } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

const currencies = [
  { value: 'EUR', label: 'EUR', description: 'Euro' },
  { value: 'USD', label: 'USD', description: 'US Dollar' },
  { value: 'PLN', label: 'PLN', description: 'Polish Zloty' },
];

function StatefulSearchSelect({
  initial,
  onChange = vi.fn(),
}: {
  initial?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState<string | undefined>(initial);
  return (
    <SearchSelect
      label="Currency"
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
      options={currencies}
      placeholder="Select currency..."
      searchPlaceholder="Search currency..."
    />
  );
}

describe('SearchSelect', () => {
  it('shows the chosen label without its description, and lists every option with its description in muted Caption', async () => {
    const screen = await render(
      <div>
        <StatefulSearchSelect initial="EUR" />
        <span className="font-caption text-text-muted">caption</span>
      </div>,
    );
    const trigger = screen.getByRole('combobox', { name: 'Currency' });
    await expect.element(trigger).toHaveTextContent('EUR');
    expect(trigger.element().textContent).not.toContain('Euro');

    await trigger.click();

    const options = screen.getByRole('option');
    expect(options.elements().map((option) => option.textContent)).toEqual([
      'EUREuro',
      'USDUS Dollar',
      'PLNPolish Zloty',
    ]);
    const look = (element: Element) => {
      const style = getComputedStyle(element);
      return [style.fontSize, style.color];
    };
    expect(look(screen.getByText('Polish Zloty').element())).toEqual(look(screen.getByText('caption').element()));
    await expect.element(screen.getByRole('option', { name: /EUR/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('typing in the search field keeps the options whose label or description contains it, ignoring case', async () => {
    const screen = await render(<StatefulSearchSelect />);
    await screen.getByRole('combobox', { name: 'Currency' }).click();
    const search = screen.getByRole('textbox', { name: 'Search currency...' });
    const shown = () =>
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.firstElementChild?.textContent);

    await search.fill('dollar');
    await expect.poll(shown).toEqual(['USD']);
    await search.fill('pl');
    await expect.poll(shown).toEqual(['PLN']);
    await search.fill('L');
    await expect.poll(shown).toEqual(['USD', 'PLN']);
  });

  it('an option whose label is the search comes first among the matches', async () => {
    const countries = [
      { value: 'GT', label: 'GT', description: 'Guatemala' },
      { value: 'UA', label: 'UA', description: 'Ukraine' },
      { value: 'UY', label: 'UY', description: 'Uruguay' },
    ];
    const screen = await render(
      <SearchSelect label="Country" value={undefined} onChange={vi.fn()} options={countries} />,
    );
    await screen.getByRole('combobox', { name: 'Country' }).click();

    await screen.getByRole('textbox', { name: 'Search...' }).fill('ua');

    const shown = () =>
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.firstElementChild?.textContent);
    await expect.poll(shown).toEqual(['UA', 'GT', 'UY']);
  });

  it('with no match the list shows one muted row "No matches"', async () => {
    const screen = await render(<StatefulSearchSelect />);
    await screen.getByRole('combobox', { name: 'Currency' }).click();

    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('xyz');

    await expect.element(screen.getByText('No matches')).toBeVisible();
    expect(screen.getByRole('option').all()).toHaveLength(0);
  });

  it('opens with the search focused and the first option highlighted; arrows move it, Enter picks it and closes', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSearchSelect onChange={onChange} />);
    const trigger = screen.getByRole('combobox', { name: 'Currency' });
    await trigger.click();
    const search = screen.getByRole('textbox', { name: 'Search currency...' });
    const highlighted = () =>
      document.querySelector('[role="option"][data-highlighted]')?.firstElementChild?.textContent;
    await expect.element(search).toHaveFocus();
    expect(highlighted()).toBe('EUR');

    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(highlighted()).toBe('PLN');
    await userEvent.keyboard('{ArrowUp}');
    expect(highlighted()).toBe('USD');
    await userEvent.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledExactlyOnceWith('USD');
    await expect.element(search).not.toBeInTheDocument();
    await expect.element(trigger).toHaveTextContent('USD');
    await expect.element(trigger).toHaveFocus();
  });

  it('typing highlights the first match, and Esc closes without a change', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSearchSelect initial="EUR" onChange={onChange} />);
    await screen.getByRole('combobox', { name: 'Currency' }).click();

    await userEvent.keyboard('zloty');
    expect(document.querySelector('[role="option"][data-highlighted]')?.firstElementChild?.textContent).toBe('PLN');
    await userEvent.keyboard('{Escape}');

    await expect.element(screen.getByRole('textbox', { name: 'Search currency...' })).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await expect.element(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('EUR');
  });

  it('in a long list the highlighted option scrolls into view', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ value: `C${i}`, label: `C${i}` }));
    const screen = await render(<SearchSelect aria-label="Many" value={undefined} onChange={vi.fn()} options={many} />);
    await screen.getByRole('combobox', { name: 'Many' }).click();

    await userEvent.keyboard('{ArrowDown>20/}');

    const option = document.querySelector('[role="option"][data-highlighted]')!;
    const list = screen.getByRole('listbox').element().getBoundingClientRect();
    const box = option.getBoundingClientRect();
    expect(option.textContent).toBe('C20');
    expect(box.top).toBeGreaterThanOrEqual(list.top);
    expect(box.bottom).toBeLessThanOrEqual(list.bottom);
  });

  it('a label longer than 240px is cut in the trigger and shown whole in a tooltip', async () => {
    const long = 'Household goods, repairs, and everything else for the apartment';
    const screen = await render(
      <div className="p-16">
        <SearchSelect aria-label="Long" value="long" onChange={vi.fn()} options={[{ value: 'long', label: long }]} />
      </div>,
    );

    expect(screen.getByRole('combobox').element().getBoundingClientRect().width).toBe(240);
    await screen.getByRole('combobox').hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);
  });

  it('an option may show an icon before its label and be emphasized on a surface-muted row', async () => {
    const screen = await render(
      <div>
        <SearchSelect
          aria-label="Institution"
          value={undefined}
          onChange={vi.fn()}
          options={[
            { value: '1', label: 'Monobank', icon: Building2 },
            { value: '0', label: 'Cash', icon: Banknote, emphasized: true },
          ]}
        />
        <span className="bg-surface-muted">muted</span>
      </div>,
    );
    await screen.getByRole('combobox', { name: 'Institution' }).click();

    const cash = screen.getByRole('option', { name: 'Cash' }).element();
    const mono = screen.getByRole('option', { name: 'Monobank' }).element();
    expect(cash.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(cash.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    const muted = getComputedStyle(screen.getByText('muted').element()).backgroundColor;
    expect(getComputedStyle(cash).backgroundColor).toBe(muted);
    const monobankHighlightedAsFirstOption = mono;
    await userEvent.hover(cash);
    expect(getComputedStyle(monobankHighlightedAsFirstOption).backgroundColor).not.toBe(muted);
  });

  it('an option with its own content shows it in place of its icon and label, keeps its label as its name, and is found by its label', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <SearchSelect
        label="Account"
        value={undefined}
        onChange={onChange}
        options={[
          { value: '0', label: 'Cash - Wallet' },
          {
            value: '1',
            label: 'Monobank - Black',
            icon: Building2,
            description: 'Closed',
            content: <b data-testid="own">Monobank Black</b>,
          },
        ]}
        placeholder="Select account..."
        searchPlaceholder="Search account..."
      />,
    );
    await screen.getByRole('combobox').click();
    await userEvent.keyboard('mono');

    const option = screen.getByRole('option', { name: 'Monobank - Black Closed' });
    await expect.element(option.getByTestId('own')).toBeVisible();
    expect(option.element().querySelectorAll('svg')).toHaveLength(0);
    expect(option.element().textContent).toBe('Monobank BlackClosed');
    await option.click();
    expect(onChange).toHaveBeenCalledWith('1');
  });

  it('the open trigger names its list with aria-controls', async () => {
    const screen = await render(<StatefulSearchSelect />);
    const trigger = screen.getByRole('combobox', { name: 'Currency' });
    await expect.element(trigger).not.toHaveAttribute('aria-controls');

    await trigger.click();

    await expect.element(trigger).toHaveAttribute('aria-controls', screen.getByRole('listbox').element().id);
  });
});
