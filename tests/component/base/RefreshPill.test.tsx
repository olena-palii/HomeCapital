import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { RefreshPill } from '../../../src/components/base';

const primary = 'rgb(31, 41, 55)';
const primaryHover = 'rgb(55, 65, 81)';
const onPrimary = 'rgb(255, 255, 255)';

const areaWithWorkingAreaPadding = (pageHeight: number, onRefresh = vi.fn()) => (
  <main data-testid="areaWithWorkingAreaPadding" className="h-64 overflow-y-auto pt-6 pb-6">
    <div className="flex min-h-full flex-col">
      <div data-testid="content" style={{ height: pageHeight }} />
      <RefreshPill onRefresh={onRefresh} />
    </div>
  </main>
);

const pillBottomAboveAreaBottom = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByTestId('areaWithWorkingAreaPadding').element().getBoundingClientRect().bottom -
  screen.getByRole('status').element().getBoundingClientRect().bottom;

describe('RefreshPill', () => {
  it('is a status "Exchange rates were updated" with a Refresh button that calls onRefresh', async () => {
    const onRefresh = vi.fn();
    const screen = await render(areaWithWorkingAreaPadding(40, onRefresh));

    await expect.element(screen.getByRole('status').getByText('Exchange rates were updated')).toBeVisible();
    await screen.getByRole('status').getByRole('button', { name: 'Refresh' }).click();

    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('is a primary pill with on-primary text and a large shadow; Refresh is outlined, primary-hover on hover', async () => {
    const screen = await render(areaWithWorkingAreaPadding(40));
    const pill = getComputedStyle(screen.getByRole('status').element());
    const refresh = screen.getByRole('button', { name: 'Refresh' });

    expect([pill.backgroundColor, pill.color]).toEqual([primary, onPrimary]);
    expect(parseFloat(pill.borderTopLeftRadius)).toBeGreaterThanOrEqual(16);
    expect(pill.boxShadow).not.toBe('none');
    expect(screen.getByRole('status').element().querySelectorAll('svg')).toHaveLength(2);
    const button = getComputedStyle(refresh.element());
    expect([button.borderTopColor, button.borderTopWidth, button.cursor]).toEqual([onPrimary, '1px', 'pointer']);
    await refresh.hover();
    expect(getComputedStyle(refresh.element()).backgroundColor).toBe(primaryHover);
  });

  it('stays on the 24px bottom padding of the areaWithWorkingAreaPadding while it scrolls', async () => {
    const screen = await render(areaWithWorkingAreaPadding(1000));
    const main = screen.getByTestId('areaWithWorkingAreaPadding').element();

    expect(pillBottomAboveAreaBottom(screen)).toBe(24);
    main.scrollTop = 300;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(pillBottomAboveAreaBottom(screen)).toBe(24);
  });

  it('at the end of the page it stands 16px under the content, covering none of it', async () => {
    const screen = await render(areaWithWorkingAreaPadding(1000));
    const main = screen.getByTestId('areaWithWorkingAreaPadding').element();

    main.scrollTop = main.scrollHeight;
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const content = screen.getByTestId('content').element().getBoundingClientRect();
    const pill = screen.getByRole('status').element().getBoundingClientRect();
    expect(pill.top - content.bottom).toBe(16);
    expect(pillBottomAboveAreaBottom(screen)).toBe(24);
  });

  it('lets clicks through the room around the pill to the content under it', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <main className="h-64 overflow-y-auto pt-6 pb-6">
        <div className="flex min-h-full flex-col">
          <button type="button" className="h-[1000px] w-full" onClick={onClick}>
            Content
          </button>
          <RefreshPill onRefresh={vi.fn()} />
        </div>
      </main>,
    );
    const pill = screen.getByRole('status').element().getBoundingClientRect();

    const leftOfPill = { x: pill.left - 8, y: pill.top + pill.height / 2 };
    const abovePill = { x: pill.left + 8, y: pill.top - 8 };
    for (const contentUnderRoomOfPill of [leftOfPill, abovePill]) {
      document
        .elementFromPoint(contentUnderRoomOfPill.x, contentUnderRoomOfPill.y)!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }

    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('sits on the bottom padding of the areaWithWorkingAreaPadding when the page is shorter than the areaWithWorkingAreaPadding', async () => {
    const screen = await render(areaWithWorkingAreaPadding(40));

    expect(pillBottomAboveAreaBottom(screen)).toBe(24);
  });
});
