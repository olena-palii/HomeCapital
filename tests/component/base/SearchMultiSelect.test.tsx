import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Landmark } from 'lucide-react';
import { SearchMultiSelect } from '../../../src/components/base';

type Code = 'EUR' | 'USD' | 'PLN';

const options = [
  { value: 'EUR' as const, label: 'EUR', description: 'Euro' },
  { value: 'USD' as const, label: 'USD', description: 'US Dollar' },
  { value: 'PLN' as const, label: 'PLN', description: 'Polish Zloty' },
];

/** SearchMultiSelect with its own state, reporting every change to `onChange`. */
function Harness({ initial, onChange = vi.fn() }: { initial: Code[]; onChange?: (values: Code[]) => void }) {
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
    const none = await render(<Harness initial={[]} />);
    await expect.element(none.getByRole('combobox', { name: 'From' })).toHaveTextContent('All currencies');
    await none.unmount();

    const one = await render(<Harness initial={['USD']} />);
    await expect.element(one.getByRole('combobox', { name: 'From' })).toHaveTextContent('USD');
    await one.unmount();

    const several = await render(<Harness initial={['EUR', 'PLN']} />);
    await expect.element(several.getByRole('combobox', { name: 'From' })).toHaveTextContent('2 selected');
    await several.unmount();

    const all = await render(<Harness initial={['EUR', 'USD', 'PLN']} />);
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
    const screen = await render(<Harness initial={['PLN']} onChange={onChange} />);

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
    const screen = await render(<Harness initial={['EUR']} onChange={onChange} />);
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
    const screen = await render(<Harness initial={['USD']} onChange={onChange} />);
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

  it('a search that matches nothing shows "No matches"', async () => {
    const screen = await render(<Harness initial={[]} />);
    await screen.getByRole('combobox', { name: 'From' }).click();

    await screen.getByRole('textbox', { name: 'Search currency...' }).fill('xyz');

    await expect.element(screen.getByText('No matches')).toBeVisible();
    expect(screen.getByRole('option').elements()).toHaveLength(0);
  });
});
