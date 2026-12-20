import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Landmark } from 'lucide-react';
import { SearchMultiSelect } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

type Code = 'EUR' | 'USD' | 'PLN';

const options = [
  { value: 'EUR' as const, label: 'EUR', description: 'Euro' },
  { value: 'USD' as const, label: 'USD', description: 'US Dollar' },
  { value: 'PLN' as const, label: 'PLN', description: 'Polish Zloty' },
];

function StatefulSearchMultiSelect({
  initial,
  onChange = vi.fn(),
}: {
  initial: Code[];
  onChange?: (values: Code[]) => void;
}) {
  const [values, setValues] = useState(initial);
  return (
    <SearchMultiSelect<Code>
      aria-label="From"
      value={values}
      onChange={(vs) => {
        setValues(vs);
        onChange(vs);
      }}
      options={options}
      placeholder="All currencies"
      allLabel="All currencies"
      searchPlaceholder="Search currency..."
    />
  );
}

describe('SearchMultiSelect', () => {
  it('the trigger shows the placeholder, the one chosen label, "{N} selected", or the all label', async () => {
    const none = await render(<StatefulSearchMultiSelect initial={[]} />);
    await expect.element(none.getByRole('combobox', { name: 'From' })).toHaveTextContent('All currencies');
    await none.unmount();

    const one = await render(<StatefulSearchMultiSelect initial={['USD']} />);
    await expect.element(one.getByRole('combobox', { name: 'From' })).toHaveTextContent('USD');
    await one.unmount();

    const several = await render(<StatefulSearchMultiSelect initial={['EUR', 'PLN']} />);
    await expect.element(several.getByRole('combobox', { name: 'From' })).toHaveTextContent('2 selected');
    await several.unmount();

    const all = await render(<StatefulSearchMultiSelect initial={['EUR', 'USD', 'PLN']} />);
    await expect.element(all.getByRole('combobox', { name: 'From' })).toHaveTextContent('All currencies');
  });

  it('an option whose label is the search comes first among the matches', async () => {
    const countries = [
      { value: 'GT', label: 'GT', description: 'Guatemala' },
      { value: 'UA', label: 'UA', description: 'Ukraine' },
      { value: 'UY', label: 'UY', description: 'Uruguay' },
    ];
    const screen = await render(
      <SearchMultiSelect
        aria-label="Countries"
        value={[]}
        onChange={vi.fn()}
        options={countries}
        placeholder="All"
        allLabel="All"
      />,
    );
    await screen.getByRole('combobox', { name: 'Countries' }).click();

    await screen.getByRole('textbox', { name: 'Search...' }).fill('ua');

    const shown = () =>
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent);
    await expect.poll(shown).toEqual(['UAUkraine', 'GTGuatemala', 'UYUruguay']);
  });

  it('the list shows each option with its description after the label, and a click toggles it in option order', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSearchMultiSelect initial={['PLN']} onChange={onChange} />);

    await screen.getByRole('combobox', { name: 'From' }).click();
    const list = screen.getByRole('listbox');
    await expect.element(list).toBeVisible();
    expect(
      list
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Select all', 'EUREuro', 'USDUS Dollar', 'PLNPolish Zloty']);
    await list.getByRole('option', { name: /EUR/ }).click();
    await list.getByRole('option', { name: /PLN/ }).click();

    expect(onChange.mock.calls).toEqual([[['EUR', 'PLN']], [['EUR']]]);
    await expect.element(list.getByRole('option', { name: /EUR/ })).toHaveAttribute('aria-selected', 'true');
    await expect.element(list.getByRole('option', { name: /PLN/ })).toHaveAttribute('aria-selected', 'false');
  });

  it('typing in the search hides the options whose label and description do not match, ignoring case; chosen ones stay chosen', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSearchMultiSelect initial={['EUR']} onChange={onChange} />);
    await screen.getByRole('combobox', { name: 'From' }).click();

    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('DOLL');

    const list = screen.getByRole('listbox');
    await expect.element(list.getByRole('option', { name: /EUR/ })).not.toBeInTheDocument();
    expect(
      list
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['USDUS Dollar']);
    await list.getByRole('option', { name: /USD/ }).click();
    expect(onChange).toHaveBeenLastCalledWith(['EUR', 'USD']);
  });

  it('Select all is shown only while the search is empty, and chooses every option, or none when all are chosen', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulSearchMultiSelect initial={['USD']} onChange={onChange} />);
    await screen.getByRole('combobox', { name: 'From' }).click();
    const selectAll = screen.getByRole('option', { name: 'Select all' });

    await selectAll.click();
    expect(onChange).toHaveBeenLastCalledWith(['EUR', 'USD', 'PLN']);
    await selectAll.click();
    expect(onChange).toHaveBeenLastCalledWith([]);

    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('eur');
    await expect.element(selectAll).not.toBeInTheDocument();
    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('');
    await expect.element(selectAll).toBeVisible();
  });

  it('an option shows its icon before the label, or its own content in place of both, and is still named by its label', async () => {
    const screen = await render(
      <SearchMultiSelect
        aria-label="Accounts"
        value={[]}
        onChange={() => {}}
        options={[
          { value: '1', label: 'Monobank', icon: Landmark },
          { value: '2', label: 'Monobank - Black', content: <b>Black of Monobank</b>, description: 'Closed' },
        ]}
        placeholder="All accounts"
        allLabel="All accounts"
      />,
    );
    await screen.getByRole('combobox', { name: 'Accounts' }).click();

    const withIcon = screen.getByRole('option', { name: 'Monobank', exact: true });
    await expect.element(withIcon).toBeVisible();
    expect(withIcon.element().querySelector('svg.lucide-landmark')).not.toBeNull();
    const withContent = screen.getByRole('option', { name: 'Monobank - Black Closed' });
    await expect.element(withContent).toHaveTextContent('Black of MonobankClosed');
  });

  it('an option shows its aside at the right end of its row', async () => {
    const screen = await render(
      <SearchMultiSelect
        aria-label="Statements"
        value={[]}
        onChange={() => {}}
        options={[
          { value: '2', label: 'april.csv', aside: '2026-04-02 09:15' },
          { value: '1', label: 'a-much-longer-name-of-march.csv', aside: '2026-03-31 18:40' },
        ]}
        placeholder="All statements"
        allLabel="All statements"
      />,
    );
    await screen.getByRole('combobox', { name: 'Statements' }).click();

    const asides = ['2026-04-02 09:15', '2026-03-31 18:40'].map((text) => screen.getByText(text));
    await expect.element(asides[0]).toBeVisible();
    const [first, second] = asides.map((aside) => aside.element().getBoundingClientRect());
    const row = screen.getByRole('option', { name: /april/ }).element().getBoundingClientRect();
    expect(first.right).toBeCloseTo(second.right, 0);
    expect(row.right - first.right).toBeLessThanOrEqual(16);
  });

  it('a long label takes at most 2 lines, cut with "...", and shows whole in a tooltip', async () => {
    const long = 'monobank black card statement for the whole first quarter of 2026 with every pending payment.csv';
    const unbroken = 'monobank_black_card_statement_for_the_whole_first_quarter_of_2026.csv';
    const screen = await render(
      <SearchMultiSelect
        aria-label="Statements"
        value={[]}
        onChange={() => {}}
        options={[
          { value: '1', label: 'april.csv' },
          { value: '2', label: long },
          { value: '3', label: unbroken },
        ]}
        placeholder="All statements"
        allLabel="All statements"
      />,
    );
    await screen.getByRole('combobox', { name: 'Statements' }).click();

    const height = (label: string) => screen.getByText(label).element().getBoundingClientRect().height;
    await expect.element(screen.getByText('april.csv')).toBeVisible();
    expect(height(long)).toBeCloseTo(height('april.csv') * 2, 0);
    expect(height(unbroken)).toBeLessThanOrEqual(height('april.csv') * 2 + 1);
    for (const label of [long, unbroken]) {
      const option = screen.getByRole('option', { name: label }).element();
      expect(option.scrollWidth).toBeLessThanOrEqual(option.clientWidth);
    }

    await screen.getByText(long).hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);
  });

  it('an aside of two lines shows one under the other at the right end of its row', async () => {
    const screen = await render(
      <SearchMultiSelect
        aria-label="Statements"
        value={[]}
        onChange={() => {}}
        options={[{ value: '1', label: 'march.csv', aside: ['2026-03-31', '18:40'] }]}
        placeholder="All statements"
        allLabel="All statements"
      />,
    );
    await screen.getByRole('combobox', { name: 'Statements' }).click();

    await expect.element(screen.getByText('18:40')).toBeVisible();
    const [date, time] = ['2026-03-31', '18:40'].map((text) =>
      screen.getByText(text).element().getBoundingClientRect(),
    );
    expect(time.top).toBeGreaterThanOrEqual(date.bottom - 1);
    expect(time.right).toBeCloseTo(date.right, 0);
  });

  it('an aside may have two lines that read the same', async () => {
    const screen = await render(
      <SearchMultiSelect
        aria-label="Statements"
        value={[]}
        onChange={() => {}}
        options={[{ value: '1', label: 'march.csv', aside: ['Pending', 'Pending'] }]}
        placeholder="All statements"
        allLabel="All statements"
      />,
    );
    await screen.getByRole('combobox', { name: 'Statements' }).click();
    await expect.element(screen.getByText('Pending').nth(1)).toBeVisible();
  });

  it('a search that matches nothing shows "No matches"', async () => {
    const screen = await render(<StatefulSearchMultiSelect initial={[]} />);
    await screen.getByRole('combobox', { name: 'From' }).click();

    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('xyz');

    await expect.element(screen.getByText('No matches')).toBeVisible();
    expect(screen.getByRole('option').elements()).toHaveLength(0);
  });
});
