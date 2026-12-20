import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { History, LayoutDashboard } from 'lucide-react';
import type { Tab } from '../../../../src/components/base';
import { ReportFrame } from '../../../../src/pages/reports/ReportFrame';
import type { ReportFrameProps } from '../../../../src/pages/reports/ReportFrame';

type ReportTab = 'overview' | 'history';

const tabs: readonly Tab<ReportTab>[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'history', label: 'History', icon: History },
];

function FrameKeepingItsTab(props: Partial<ReportFrameProps<ReportTab>>) {
  const [tab, setTab] = useState<ReportTab>('overview');
  return (
    <ReportFrame
      title="Expenses Report"
      report={{ stale: false, firstLoad: false }}
      onRefresh={() => {}}
      tabsLabel="Expenses report sections"
      tabs={tabs}
      tab={tab}
      onTabChange={setTab}
      emptyTabs={{}}
      emptyText="No data available for 2025"
      {...props}
    >
      {tab === 'overview' && <section>Overview sections</section>}
      {tab === 'history' && <section>History sections</section>}
    </ReportFrame>
  );
}

describe('ReportFrame', () => {
  it('shows the title, the period bar, the tabs, and the sections of the open tab', async () => {
    const screen = await render(
      <FrameKeepingItsTab periodBar={{ period: '2025-03-01 – 2025-11-22', monthlyNote: 'Mar–Oct' }} />,
    );

    await expect.element(screen.getByRole('heading', { level: 1, name: 'Expenses Report' })).toBeVisible();
    await expect.element(screen.getByText('2025-03-01 – 2025-11-22')).toBeVisible();
    await expect.element(screen.getByRole('tablist', { name: 'Expenses report sections' })).toBeVisible();
    await expect.element(screen.getByText('Overview sections')).toBeVisible();

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('History sections')).toBeVisible();
    expect(screen.getByText('Overview sections').query()).toBeNull();
  });

  it('has no period bar until the period is known', async () => {
    const screen = await render(<FrameKeepingItsTab periodBar={null} />);
    await expect.element(screen.getByText('Overview sections')).toBeVisible();
    expect(screen.getByText('Report Period:').query()).toBeNull();
  });

  it('the open tab shows one empty state instead of its sections when it is empty', async () => {
    const screen = await render(<FrameKeepingItsTab emptyTabs={{ history: true }} />);
    await expect.element(screen.getByText('Overview sections')).toBeVisible();
    expect(screen.getByText('No data available for 2025').query()).toBeNull();

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();
    expect(screen.getByText('History sections').query()).toBeNull();
  });

  it('shows the refresh pill when the report or something else of the page is stale, and the export alert', async () => {
    const onRefresh = vi.fn();
    const screen = await render(<FrameKeepingItsTab onRefresh={onRefresh} exportAlert={<p>Could not export</p>} />);
    expect(screen.getByRole('button', { name: 'Refresh' }).query()).toBeNull();
    await expect.element(screen.getByText('Could not export')).toBeVisible();

    await screen.rerender(<FrameKeepingItsTab onRefresh={onRefresh} stale />);
    await screen.getByRole('button', { name: 'Refresh' }).click();
    expect(onRefresh).toHaveBeenCalledOnce();

    await screen.rerender(<FrameKeepingItsTab report={{ stale: true, firstLoad: false }} />);
    await expect.element(screen.getByRole('button', { name: 'Refresh' })).toBeVisible();
  });
});
