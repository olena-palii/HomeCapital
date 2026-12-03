import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ReportPage } from '../../../src/components/reports';
import { WorkingArea } from '../../../src/layout/WorkingArea';

describe('ReportPage', () => {
  it('shows its title in Title text and its sections under it, 32px apart', async () => {
    const screen = await render(
      <ReportPage title="Expenses Report">
        <section>First</section>
        <section>Second</section>
      </ReportPage>,
    );

    const title = screen.getByRole('heading', { level: 1, name: 'Expenses Report' }).element();
    const first = screen.getByText('First').element();
    const second = screen.getByText('Second').element();
    const style = getComputedStyle(title);
    expect({
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      color: style.color,
      toFirst: first.getBoundingClientRect().top - title.getBoundingClientRect().bottom,
      toSecond: second.getBoundingClientRect().top - first.getBoundingClientRect().bottom,
    }).toEqual({ fontSize: '20px', fontWeight: '600', color: 'rgb(55, 65, 81)', toFirst: 32, toSecond: 32 });
  });

  it('during firstLoad the title shows and the sections stay out of sight until the loading indicator would show', async () => {
    const screen = await render(
      <ReportPage title="Expenses Report" firstLoad>
        <section>First</section>
      </ReportPage>,
    );

    await expect.element(screen.getByRole('heading', { level: 1, name: 'Expenses Report' })).toBeVisible();
    expect(getComputedStyle(screen.getByText('First').element()).visibility).toBe('hidden');
    await expect.element(screen.getByText('First'), { timeout: 1000 }).toBeVisible();
  });

  it('after firstLoad the sections show at once', async () => {
    const screen = await render(
      <ReportPage title="Expenses Report" firstLoad>
        <section>First</section>
      </ReportPage>,
    );

    expect(getComputedStyle(screen.getByText('First').element()).visibility).toBe('hidden');
    await screen.rerender(
      <ReportPage title="Expenses Report">
        <section>First</section>
      </ReportPage>,
    );
    expect(getComputedStyle(screen.getByText('First').element()).visibility).toBe('visible');
  });

  it('without stale there is no pill', async () => {
    const screen = await render(
      <ReportPage title="Expenses Report" onRefresh={() => {}}>
        <section>First</section>
      </ReportPage>,
    );

    await expect.element(screen.getByText('First')).toBeVisible();
    expect(screen.getByText('Exchange rates were updated').elements()).toHaveLength(0);
    expect(screen.getByRole('button').elements()).toHaveLength(0);
  });

  it('with stale a status pill "Exchange rates were updated" has a Refresh button that calls onRefresh, and no close button', async () => {
    const onRefresh = vi.fn();
    const screen = await render(
      <ReportPage title="Expenses Report" stale onRefresh={onRefresh}>
        <section>First</section>
      </ReportPage>,
    );

    await expect.element(screen.getByRole('status').getByText('Exchange rates were updated')).toBeVisible();
    expect(
      screen
        .getByRole('button')
        .elements()
        .map((button) => button.textContent),
    ).toEqual(['Refresh']);
    await screen.getByRole('button', { name: 'Refresh' }).click();
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('on a page shorter than the working area the pill is at its bottom too', async () => {
    const screen = await render(
      <div style={{ display: 'flex', height: 400, width: 800 }}>
        <WorkingArea page="reports/expenses">
          <ReportPage title="Expenses Report" stale onRefresh={() => {}}>
            <section>First</section>
          </ReportPage>
        </WorkingArea>
      </div>,
    );

    const pill = screen.getByRole('status');
    await expect.element(pill).toBeVisible();
    const frame = screen.getByRole('main').element().getBoundingClientRect();
    expect(Math.round(frame.bottom - pill.element().getBoundingClientRect().bottom)).toBe(24);
  });
});
