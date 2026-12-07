import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { ChartColumn, Database } from 'lucide-react';
import { Tabs } from '../../../src/components/base';

type Tab = 'data' | 'reports';

const tabs = [
  { value: 'data' as const, label: 'Data', icon: Database },
  { value: 'reports' as const, label: 'Reports', icon: ChartColumn },
];

function Menu({ onChange = () => {} }: { onChange?: (value: Tab) => void }) {
  const [tab, setTab] = useState<Tab>('data');
  return (
    <Tabs<Tab>
      label="Menu"
      value={tab}
      onChange={(value) => {
        setTab(value);
        onChange(value);
      }}
      tabs={tabs}
    >
      <p>{tab === 'data' ? 'Data items' : 'Report items'}</p>
    </Tabs>
  );
}

describe('Tabs', () => {
  it('the tab list is named by its label and shows a tab per entry, the active one selected, and its content', async () => {
    const screen = await render(<Menu />);

    const list = screen.getByRole('tablist', { name: 'Menu' });
    await expect.element(list.getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
    await expect.element(list.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'false');
    await expect.element(screen.getByRole('tabpanel')).toHaveTextContent('Data items');
  });

  it('clicking another tab calls onChange with its value', async () => {
    const onChange = vi.fn();
    const screen = await render(<Menu onChange={onChange} />);

    await screen.getByRole('tab', { name: 'Reports' }).click();

    expect(onChange).toHaveBeenCalledWith('reports');
    await expect.element(screen.getByRole('tabpanel')).toHaveTextContent('Report items');
  });

  it('the Right arrow on the focused tab selects the next tab', async () => {
    const screen = await render(<Menu />);

    await userEvent.tab();
    await expect.element(screen.getByRole('tab', { name: 'Data' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');

    await expect.element(screen.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'true');
    await expect.element(screen.getByRole('tabpanel')).toHaveTextContent('Report items');
  });

  it('a tab clicked with the mouse shows no focus ring, and a tab reached with the keyboard does', async () => {
    const screen = await render(<Menu />);
    const focusRing = (name: string) =>
      getComputedStyle(screen.getByRole('tab', { name }).element()).outlineStyle !== 'none';

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await expect.element(screen.getByRole('tab', { name: 'Reports' })).toHaveFocus();
    expect(focusRing('Reports')).toBe(false);

    await userEvent.keyboard('{ArrowLeft}');
    await expect.element(screen.getByRole('tab', { name: 'Data' })).toHaveFocus();
    expect(focusRing('Data')).toBe(true);
  });

  it('listClassName sets the least width of the tab list, and a tab stays on one line', async () => {
    const screen = await render(
      <Tabs<Tab> label="Custom Tabs" value="data" onChange={() => {}} tabs={tabs} listClassName="min-w-fit">
        <p>Custom content</p>
      </Tabs>,
    );

    const list = screen.getByRole('tablist', { name: 'Custom Tabs' });
    expect(getComputedStyle(list.element()).minWidth).toBe('fit-content');
    expect(getComputedStyle(screen.getByRole('tab', { name: 'Data' }).element()).whiteSpace).toBe('nowrap');
  });
});

describe('Tabs aligned to the start', () => {
  it('tabs aligned to the start keep every tab, with its count and tone', async () => {
    const screen = await render(
      <Tabs<'pending' | 'approved' | 'ignored'>
        label="Status"
        value="pending"
        onChange={() => {}}
        align="start"
        tabs={[
          { value: 'pending', label: 'Pending 3', tone: 'warning' },
          { value: 'approved', label: 'Approved 12', tone: 'success' },
          { value: 'ignored', label: 'Ignored 0', tone: 'neutral' },
        ]}
      >
        <p>Pending rows</p>
      </Tabs>,
    );

    const list = screen.getByRole('tablist', { name: 'Status' });
    expect(
      list
        .getByRole('tab')
        .elements()
        .map((tab) => tab.textContent),
    ).toEqual(['Pending 3', 'Approved 12', 'Ignored 0']);
    await expect.element(list.getByRole('tab', { name: 'Pending 3' })).toHaveAttribute('aria-selected', 'true');
  });
});
