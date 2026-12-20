import { tokenColor } from '../token-color';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { DataToolbar, FilterGroup } from '../../../src/components/data';
import type { Column, DataToolbarProps, Selection } from '../../../src/components/data';
import { shownTooltip } from '../tooltip';

type Row = { id: number; name: string };

const filters = { content: <p>Mandatory filter</p>, changed: false, onReset: vi.fn() };

const columns: Column<Row>[] = [
  { id: 'date', header: 'Date', kind: 'date' },
  { id: 'amount', header: 'Amount', kind: 'amount' },
  { id: 'name', header: 'Name', kind: 'text' },
];

type ToolbarGroup = DataToolbarProps<Row>['toolbar'];

function toolbar(parts: Partial<ToolbarGroup> = {}, rest: Omit<DataToolbarProps<Row>, 'toolbar'> = {}) {
  return <DataToolbar<Row> toolbar={{ search: '', onSearchChange: vi.fn(), ...parts }} {...rest} />;
}

describe('DataToolbar', () => {
  it('shows a search field named "Search" with the placeholder "Search..."', async () => {
    const screen = await render(toolbar());

    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search...');
  });

  it('typing in the search calls onSearchChange after the pause', async () => {
    const onSearchChange = vi.fn();
    const screen = await render(toolbar({ onSearchChange }));

    await userEvent.type(screen.getByRole('textbox', { name: 'Search' }), 'food');

    await vi.waitFor(() => expect(onSearchChange).toHaveBeenCalledWith('food'));
  });

  it('Columns shows "All columns" with an option per header; unticking one reports it hidden, and hidden ones are unticked', async () => {
    const onChange = vi.fn();
    const screen = await render(toolbar({ columns: { all: columns, hidden: [], onChange } }));

    await screen.getByRole('button', { name: 'All columns' }).click();
    const options = screen
      .getByRole('menuitemcheckbox')
      .elements()
      .map((option) => option.textContent);
    await screen.getByRole('menuitemcheckbox', { name: 'Amount' }).click();
    await screen.rerender(toolbar({ columns: { all: columns, hidden: ['amount'], onChange } }));

    expect(options).toEqual(['Select all', 'Date', 'Amount', 'Name']);
    expect(onChange).toHaveBeenCalledWith(['amount']);
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Amount' })).not.toBeChecked();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Date' })).toBeChecked();
  });

  it('every column can be unticked: unticking the last shown one reports every column hidden', async () => {
    const onChange = vi.fn();
    const screen = await render(toolbar({ columns: { all: columns, hidden: ['date', 'amount'], onChange } }));

    await screen.getByRole('button', { name: 'Name' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Name' }).click();

    expect(onChange).toHaveBeenCalledWith(['date', 'amount', 'name']);
  });

  it('without columns there is no Columns dropdown, and without filters no Filters button', async () => {
    const bare = await render(toolbar());
    const none = [
      bare.getByRole('button', { name: 'All columns' }).query(),
      bare.getByRole('button', { name: 'Filters' }).query(),
    ];
    await bare.unmount();
    const full = await render(toolbar({ columns: { all: columns, hidden: [], onChange: vi.fn() }, filters }));

    expect(none).toEqual([null, null]);
    await expect.element(full.getByRole('button', { name: 'All columns' })).toBeVisible();
    await expect.element(full.getByRole('button', { name: 'Filters' })).toBeVisible();
  });

  it('is one 34px row: Filters, Columns, and Search 8px apart, and the actions at the right end', async () => {
    const screen = await render(
      <div className="w-[900px]">
        {toolbar({
          columns: { all: columns, hidden: [], onChange: vi.fn() },
          filters,
          actions: <button type="button">Sync rates</button>,
        })}
      </div>,
    );
    const box = (element: Element) => element.getBoundingClientRect();
    const filtersBox = box(screen.getByRole('button', { name: 'Filters' }).element());
    const columnsBox = box(screen.getByRole('button', { name: 'All columns' }).element());
    const searchBox = box(screen.getByRole('textbox', { name: 'Search' }).element());
    const actionsBox = box(screen.getByRole('button', { name: 'Sync rates' }).element());
    const row = box(screen.container.firstElementChild!.firstElementChild!);

    expect(row.height).toBe(34);
    expect([columnsBox.left - filtersBox.right, searchBox.left - columnsBox.right]).toEqual([8, 8]);
    expect(actionsBox.right).toBe(row.right);
  });

  it('in a narrow row Search shrinks first, down to 112px, while Filters, Columns, and the actions keep their width', async () => {
    const widths = async (width: number) => {
      const screen = await render(
        <div style={{ width }}>
          {toolbar({
            columns: { all: columns, hidden: [], onChange: vi.fn() },
            filters,
            actions: <button type="button">Sync rates</button>,
          })}
        </div>,
      );
      const width_ = (element: Element) => element.getBoundingClientRect().width;
      const result = [
        width_(screen.getByRole('button', { name: 'Filters' }).element()),
        width_(screen.getByRole('button', { name: 'All columns' }).element()),
        width_(screen.getByRole('button', { name: 'Sync rates' }).element()),
        width_(screen.getByRole('textbox', { name: 'Search' }).element()),
      ];
      await screen.unmount();
      return result;
    };

    const wide = await widths(900);
    const narrow = await widths(520);
    const narrowest = await widths(200);

    expect(wide[3]).toBe(320);
    expect(narrow.slice(0, 3)).toEqual(wide.slice(0, 3));
    expect(narrow[3]).toBeLessThan(320);
    expect(narrow[3]).toBeGreaterThan(112);
    expect(narrowest).toEqual([...wide.slice(0, 3), 112]);
  });
});

describe('DataToolbar filters', () => {
  const chevronOfFilters = (button: Element) => (button.querySelector('svg.lucide-chevron-up') ? 'up' : 'down');

  it('the panel is collapsed at first; Filters shows it with its content, and again hides it', async () => {
    const screen = await render(toolbar({ filters }));
    const button = screen.getByRole('button', { name: 'Filters' });
    const content = screen.getByText('Mandatory filter');
    const states: unknown[] = [];
    const record = () =>
      states.push([
        button.element().getAttribute('aria-expanded'),
        chevronOfFilters(button.element()),
        content.query() !== null,
      ]);

    record();
    await button.click();
    record();
    await button.click();
    record();

    expect(states).toEqual([
      ['false', 'down', false],
      ['true', 'up', true],
      ['false', 'down', false],
    ]);
  });

  it('while a filter is changed, Filters has an accent dot on its icon and is named "Filters, changed"', async () => {
    const accentColoredElementsInFilters = (button: Element) =>
      [...button.querySelectorAll('*')].filter(
        (element) => getComputedStyle(element).backgroundColor === tokenColor('accent'),
      );
    const screen = await render(toolbar({ filters }));
    const plain = accentColoredElementsInFilters(
      screen.getByRole('button', { name: 'Filters', exact: true }).element(),
    );
    await screen.rerender(toolbar({ filters: { ...filters, changed: true } }));
    const button = screen.getByRole('button', { name: 'Filters, changed' }).element();
    const [dot] = accentColoredElementsInFilters(button);
    const icon = button.querySelector('svg.lucide-funnel, svg.lucide-filter')!.getBoundingClientRect();
    const box = dot.getBoundingClientRect();

    expect(plain).toEqual([]);
    expect(accentColoredElementsInFilters(button)).toHaveLength(1);
    expect(box.width).toBeLessThanOrEqual(8);
    expect(box.left).toBeGreaterThan(icon.left);
    expect(box.top).toBeLessThan(icon.top + icon.height / 2);
  });

  it('the panel is a surface-muted box with a border, Large radius, and 12px top and 16px side padding, 12px under the toolbar row', async () => {
    const screen = await render(toolbar({ filters }));
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' }).element();
    const style = getComputedStyle(panel);
    const gap =
      panel.getBoundingClientRect().top -
      screen.getByRole('button', { name: 'Filters' }).element().getBoundingClientRect().bottom;

    expect([
      style.backgroundColor,
      style.borderTopColor,
      style.borderTopWidth,
      style.borderRadius,
      style.padding,
    ]).toEqual(['rgb(249, 250, 251)', 'rgb(229, 231, 235)', '1px', '8px', '12px 16px 16px']);
    expect(gap).toBe(12);
  });

  it('the title row has "Filters" in Label text 12px under the top, Reset only while a filter is changed, and a faint Close filters that darkens on hover; Reset calls onReset and never moves the groups', async () => {
    const onReset = vi.fn();
    const screen = await render(toolbar({ filters: { ...filters, onReset } }));
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    const title = panel.getByText('Filters', { exact: true }).element();
    const reset = screen.getByRole('button', { name: 'Reset' });
    const where = () => screen.getByText('Mandatory filter').element().getBoundingClientRect().toJSON() as DOMRect;
    const hidden = [reset.query(), where()];

    await screen.rerender(toolbar({ filters: { ...filters, changed: true, onReset } }));
    const closeButton = screen.getByRole('button', { name: 'Close filters' });
    const close = closeButton.element().getBoundingClientRect();
    const resting = getComputedStyle(closeButton.element()).color;
    await closeButton.hover();
    const hovered = getComputedStyle(closeButton.element());
    const hover = [hovered.color, hovered.backgroundColor];
    const resetBox = reset.element().getBoundingClientRect();
    const shown = where();
    const style = getComputedStyle(title);
    const box = title.getBoundingClientRect();
    const top = panel.element().getBoundingClientRect().top;
    await reset.click();

    expect(hidden[0]).toBeNull();
    expect(shown).toEqual(hidden[1]);
    expect([style.fontSize, style.fontWeight, style.color]).toEqual(['14px', '500', 'rgb(55, 65, 81)']);
    const twelvePxUnderTheTopWithTheOnePxBorder = 13;
    expect([box.top - top, shown.top - box.bottom]).toEqual([twelvePxUnderTheTopWithTheOnePxBorder, 12]);
    const closeStandsOutOfTheRowEvenly = [4, 4];
    expect([close.left - resetBox.right, close.height, box.top - close.top, close.bottom - box.bottom]).toEqual([
      8,
      28,
      ...closeStandsOutOfTheRowEvenly,
    ]);
    expect([resting, ...hover]).toEqual(['rgb(136, 144, 156)', 'rgb(55, 65, 81)', 'rgba(0, 0, 0, 0)']);
    expect(onReset).toHaveBeenCalledOnce();
  });

  it('Close filters collapses the panel, and the focus moves to Filters', async () => {
    const screen = await render(toolbar({ filters }));
    const button = screen.getByRole('button', { name: 'Filters' });
    await button.click();

    await screen.getByRole('button', { name: 'Close filters' }).click();

    expect(screen.getByRole('region', { name: 'Filters' }).query()).toBeNull();
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');
    await expect.element(button).toHaveFocus();
  });

  it('a FilterGroup is a group named by its title, in Label style 8px above its control, with an accent dot after the title when changed', async () => {
    const screen = await render(
      <FilterGroup title="Mandatory">
        <button type="button">All</button>
      </FilterGroup>,
    );
    const group = screen.getByRole('group', { name: 'Mandatory' });
    const title = screen.getByText('Mandatory');
    const style = getComputedStyle(title.element());
    const gap =
      screen.getByRole('button', { name: 'All' }).element().getBoundingClientRect().top -
      title.element().getBoundingClientRect().bottom;
    const dots = () =>
      [...group.element().querySelectorAll('*')].filter(
        (el) => getComputedStyle(el).backgroundColor === tokenColor('accent'),
      );

    await expect.element(group).toBeVisible();
    expect([style.fontSize, style.fontWeight, gap]).toEqual(['14px', '500', 8]);
    expect(dots()).toHaveLength(0);

    await screen.rerender(
      <FilterGroup title="Mandatory" changed>
        <button type="button">All</button>
      </FilterGroup>,
    );
    const [dot] = dots();
    const titleBox = title.element().getBoundingClientRect();
    const dotBox = dot.getBoundingClientRect();
    expect(dots()).toHaveLength(1);
    expect(dotBox.left).toBeGreaterThan(titleBox.right);
    expect(dotBox.top).toBeLessThan(titleBox.top + titleBox.height / 2);
  });

  it('groups stand 32px apart in a row and wrap to a next row 16px below', async () => {
    const groups = ['First', 'Second', 'Third'].map((title) => (
      <FilterGroup key={title} title={title}>
        <div className="h-8 w-40" />
      </FilterGroup>
    ));
    const screen = await render(
      <div className="w-[500px]">{toolbar({ filters: { ...filters, content: groups } })}</div>,
    );
    await screen.getByRole('button', { name: 'Filters' }).click();
    const box = (name: string) => screen.getByRole('group', { name }).element().getBoundingClientRect();

    expect(box('Second').left - box('First').right).toBe(32);
    expect(box('Second').top).toBe(box('First').top);
    expect(box('Third').left).toBe(box('First').left);
    expect(box('Third').top - box('First').bottom).toBe(16);
  });
});

describe('DataToolbar selection bar', () => {
  const everyPartAndASelectionBarOf23Records = (selection: Selection, onChange = vi.fn()) =>
    toolbar(
      { columns: { all: columns, hidden: [], onChange: vi.fn() }, filters },
      { selectionToolbar: { selection, total: 23, onChange, actions: <button type="button">Delete</button> } },
    );

  it('with rows picked, the selection bar replaces the toolbar: the count, Clear selection, and the actions', async () => {
    const screen = await render(everyPartAndASelectionBarOf23Records({ all: false, ids: [3, 5] }));

    await expect.element(screen.getByText('2 selected')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Clear selection' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Delete' })).toBeVisible();
    expect([
      screen.getByRole('textbox', { name: 'Search' }).query(),
      screen.getByRole('button', { name: 'All columns' }).query(),
      screen.getByRole('button', { name: 'Filters' }).query(),
    ]).toEqual([null, null, null]);
  });

  it('with every record but one selected it counts the total less the unticked; with none, the toolbar is shown', async () => {
    const screen = await render(everyPartAndASelectionBarOf23Records({ all: true, except: [4] }));
    await expect.element(screen.getByText('22 selected')).toBeVisible();

    await screen.rerender(everyPartAndASelectionBarOf23Records({ all: false, ids: [] }));
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Clear selection' }).query()).toBeNull();
  });

  it('with every matching record selected it says so: "All 23 selected"', async () => {
    const screen = await render(everyPartAndASelectionBarOf23Records({ all: true, except: [] }));

    await expect.element(screen.getByText('All 23 selected')).toBeVisible();
  });

  it('Clear selection reports an empty selection', async () => {
    const onChange = vi.fn();
    const screen = await render(everyPartAndASelectionBarOf23Records({ all: true, except: [] }, onChange));

    await screen.getByRole('button', { name: 'Clear selection' }).click();

    expect(onChange).toHaveBeenCalledWith({ all: false, ids: [] });
  });

  it('after Clear selection by keyboard the focus is on the first control of the toolbar that comes back', async () => {
    function Harness({ withFilters }: { withFilters: boolean }) {
      const [selection, setSelection] = useState<Selection>({ all: false, ids: [3] });
      return toolbar(
        { columns: { all: columns, hidden: [], onChange: vi.fn() }, filters: withFilters ? filters : undefined },
        { selectionToolbar: { selection, total: 23, onChange: setSelection } },
      );
    }
    const clearByKeyboard = async (screen: Awaited<ReturnType<typeof render>>) => {
      (screen.getByRole('button', { name: 'Clear selection' }).element() as HTMLElement).focus();
      await userEvent.keyboard('{Enter}');
    };

    const full = await render(<Harness withFilters />);
    await clearByKeyboard(full);
    await expect.element(full.getByRole('button', { name: 'Filters' })).toHaveFocus();
    await full.unmount();

    const plain = await render(<Harness withFilters={false} />);
    await clearByKeyboard(plain);
    await expect.element(plain.getByRole('button', { name: 'All columns' })).toHaveFocus();
  });

  it('the selection bar takes the place and height of the toolbar; the count and an X to clear sit in a bordered chip at its left', async () => {
    const screen = await render(
      <div className="w-[700px]">{everyPartAndASelectionBarOf23Records({ all: false, ids: [] })}</div>,
    );
    const root = () => screen.container.firstElementChild!.firstElementChild!;
    const toolbarBox = root().getBoundingClientRect().toJSON() as DOMRect;

    await screen.rerender(
      <div className="w-[700px]">{everyPartAndASelectionBarOf23Records({ all: false, ids: [3] })}</div>,
    );
    const clear = screen.getByRole('button', { name: 'Clear selection' }).element();
    const chip = screen.getByText('1 selected').element().parentElement!;
    const chipBox = chip.getBoundingClientRect();
    const chipStyle = getComputedStyle(chip);

    expect(root().getBoundingClientRect().toJSON()).toEqual(toolbarBox);
    expect(getComputedStyle(root()).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect([chipBox.left - toolbarBox.left, chipBox.height]).toEqual([0, 34]);
    expect([chipStyle.borderTopColor, chipStyle.borderTopWidth, chipStyle.borderTopLeftRadius]).toEqual([
      'rgb(209, 213, 219)',
      '1px',
      '6px',
    ]);
    expect(chip.contains(clear)).toBe(true);
    expect(clear.querySelector('svg')!.classList.contains('lucide-x')).toBe(true);
    await screen.getByRole('button', { name: 'Clear selection' }).hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Clear selection');
  });

  it('an open filter panel stays in place while rows are selected, with its controls and Reset disabled and dimmed; they work again after', async () => {
    const onReset = vi.fn();
    const onPick = vi.fn();
    const content = (
      <button type="button" className="disabled:opacity-50" onClick={onPick}>
        All
      </button>
    );
    const picking = (selection: Selection) =>
      toolbar(
        { filters: { content, changed: true, onReset } },
        { selectionToolbar: { selection, total: 23, onChange: vi.fn() } },
      );
    const screen = await render(picking({ all: false, ids: [] }));
    await screen.getByRole('button', { name: 'Filters, changed' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    const before = panel.element().getBoundingClientRect().toJSON() as DOMRect;

    await screen.rerender(picking({ all: false, ids: [3] }));
    const during = panel.element().getBoundingClientRect().toJSON() as DOMRect;
    const control = screen.getByRole('button', { name: 'All' });
    const reset = screen.getByRole('button', { name: 'Reset' });
    const clickThatDoesNothingOnADisabledButton = (button: typeof control) =>
      (button.element() as HTMLButtonElement).click();
    clickThatDoesNothingOnADisabledButton(control);
    clickThatDoesNothingOnADisabledButton(reset);
    const dimmed = [control.element(), reset.element()].map((element) => getComputedStyle(element).opacity);
    const disabled = [control, reset, screen.getByRole('button', { name: 'Close filters' })].map((button) =>
      (button.element() as HTMLButtonElement).matches(':disabled'),
    );

    await screen.rerender(picking({ all: false, ids: [] }));
    await control.click();
    await reset.click();

    expect(during).toEqual(before);
    expect(dimmed).toEqual(['0.5', '0.5']);
    expect(disabled).toEqual([true, true, false]);
    expect([onPick.mock.calls.length, onReset.mock.calls.length]).toEqual([1, 1]);
  });

  it('while rows are selected Close filters still collapses the panel and the focus moves to Clear selection; a closed panel stays closed after', async () => {
    const screen = await render(everyPartAndASelectionBarOf23Records({ all: false, ids: [] }));
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.rerender(everyPartAndASelectionBarOf23Records({ all: false, ids: [3] }));

    await screen.getByRole('button', { name: 'Close filters' }).click();
    const whileSelected = screen.getByRole('region', { name: 'Filters' }).query();
    const focused = document.activeElement?.getAttribute('aria-label');
    await screen.rerender(everyPartAndASelectionBarOf23Records({ all: false, ids: [] }));

    expect(whileSelected).toBeNull();
    expect(focused).toBe('Clear selection');
    expect(screen.getByRole('region', { name: 'Filters' }).query()).toBeNull();
  });
});
