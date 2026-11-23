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

  it('applies listClassName and tabClassName to the tab list and triggers', async () => {
    const screen = await render(
      <Tabs<Tab>
        label="Custom Tabs"
        value="data"
        onChange={() => {}}
        tabs={tabs}
        listClassName="min-w-fit"
        tabClassName="min-w-36"
      >
        <p>Custom content</p>
      </Tabs>,
    );

    const list = screen.getByRole('tablist', { name: 'Custom Tabs' });
    expect(list.element().className).toContain('min-w-fit');
    const tab = screen.getByRole('tab', { name: 'Data' });
    expect(tab.element().className).toContain('min-w-36');
    expect(tab.element().className).toContain('whitespace-nowrap');
  });
});
