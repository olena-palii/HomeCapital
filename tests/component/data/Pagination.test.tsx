import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Pagination } from '../../../src/components/data';
import type { PaginationProps } from '../../../src/components/data';

function pagination(props: Partial<PaginationProps>) {
  return <Pagination page={1} pageSize={10} total={248} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} {...props} />;
}

describe('Pagination', () => {
  it('shows the range of the page, the number of records, and the page of the page count', async () => {
    const screen = await render(pagination({ page: 2, total: 1248 }));

    await expect.element(screen.getByText('11-20 of 1,248')).toBeVisible();
    await expect.element(screen.getByText('2 / 125')).toBeVisible();
  });

  it('Next, Previous, First, and Last go to the next, the previous, the first, and the last page', async () => {
    const onPageChange = vi.fn();
    const screen = await render(pagination({ page: 3, onPageChange }));

    for (const name of ['Next page', 'Previous page', 'First page', 'Last page']) {
      await screen.getByRole('button', { name }).click();
    }

    expect(onPageChange.mock.calls).toEqual([[4], [2], [1], [25]]);
  });

  it('First and Previous are disabled on the first page, Next and Last on the last', async () => {
    const enabled = () =>
      ['First page', 'Previous page', 'Next page', 'Last page'].map(
        (name) => !(screen.getByRole('button', { name }).element() as HTMLButtonElement).disabled,
      );
    const screen = await render(pagination({ page: 1 }));
    const onFirst = enabled();
    await screen.rerender(pagination({ page: 25 }));

    expect([onFirst, enabled()]).toEqual([
      [false, false, true, true],
      [true, true, false, false],
    ]);
  });

  it('with no records it shows "0 of 0" and "0 / 0", and all four buttons are disabled', async () => {
    const screen = await render(pagination({ total: 0 }));

    await expect.element(screen.getByText('0 of 0')).toBeVisible();
    await expect.element(screen.getByText('0 / 0')).toBeVisible();
    for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) {
      await expect.element(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('"Rows per page" offers 5, 10, 20, 50, and 100, and choosing 20 reports it', async () => {
    const onPageSizeChange = vi.fn();
    const screen = await render(pagination({ onPageSizeChange }));

    await screen.getByRole('combobox', { name: 'Rows per page' }).click();
    const options = screen
      .getByRole('option')
      .elements()
      .map((option) => option.textContent);
    await screen.getByRole('option', { name: '20' }).click();

    expect(options).toEqual(['5', '10', '20', '50', '100']);
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  it('texts are Body text-muted with their numbers in Numeric, and the buttons are as high as the dropdown', async () => {
    const screen = await render(pagination({ page: 2 }));
    const font = (text: string) =>
      getComputedStyle(screen.getByText(text, { exact: true }).element()).fontFamily.split(',')[0];
    const muted = getComputedStyle(screen.getByText('Rows per page', { exact: true }).element());

    expect([font('11-20'), font('248'), font('2 / 25'), muted.color, muted.fontSize]).toEqual([
      '"JetBrains Mono"',
      '"JetBrains Mono"',
      '"JetBrains Mono"',
      'rgb(100, 108, 120)',
      '14px',
    ]);
    const height = (element: Element) => element.getBoundingClientRect().height;
    expect(height(screen.getByRole('button', { name: 'Next page' }).element())).toBe(
      height(screen.getByRole('combobox', { name: 'Rows per page' }).element()),
    );
  });
});

describe('Pagination layout', () => {
  const renderIn900px = (page: number) => render(<div className="w-[900px]">{pagination({ page, total: 1248 })}</div>);
  const left = (element: Element) => Math.round(element.getBoundingClientRect().left);

  it('starts at the left with the range, then the page buttons, then Rows per page, and the row ends well before its 900px', async () => {
    const screen = await renderIn900px(1);
    await expect.element(screen.getByText('1-10 of 1,248')).toBeVisible();
    const [range, firstPage, rowsPerPage] = [
      screen.getByText(/ of 1,248$/).element(),
      screen.getByRole('button', { name: 'First page' }).element(),
      screen.getByText('Rows per page', { exact: true }).element(),
    ].map(left);
    expect(range < firstPage && firstPage < rowsPerPage).toBe(true);
    expect(
      screen.getByRole('combobox', { name: 'Rows per page' }).element().getBoundingClientRect().right,
    ).toBeLessThan(700);
  });

  it('a longer range does not push the buttons: its room is that of the longest range, which starts at the left edge of the row and ends 16px before the buttons', async () => {
    const screen = await renderIn900px(1);
    const parts = () => [
      screen.getByText(/ of 1,248$/).element(),
      screen.getByRole('button', { name: 'First page' }).element(),
      screen.getByText('Rows per page', { exact: true }).element(),
    ];
    await expect.element(screen.getByText('1-10 of 1,248')).toBeVisible();
    const first = parts().map(left);

    await screen.rerender(<div className="w-[900px]">{pagination({ page: 125, total: 1248 })}</div>);
    await expect.element(screen.getByText('1,241-1,248 of 1,248')).toBeVisible();
    expect(parts().map(left).slice(1)).toEqual(first.slice(1));
    const longestRange = parts()[0];
    expect(left(longestRange)).toBe(left(screen.container.firstElementChild!));
    expect(first[1] - Math.round(longestRange.getBoundingClientRect().right)).toBe(16);
  });

  it('a longer page number does not push Next and Last', async () => {
    const screen = await renderIn900px(125);
    await expect.element(screen.getByText('1,241-1,248 of 1,248')).toBeVisible();
    const next = () => left(screen.getByRole('button', { name: 'Next page' }).element());
    const onLast = next();
    await screen.rerender(<div className="w-[900px]">{pagination({ page: 1, total: 1248 })}</div>);
    await expect.element(screen.getByText('1 / 125')).toBeVisible();
    expect(next()).toBe(onLast);
  });
});

describe('Pagination on a narrow page', () => {
  const verticalMiddleToTellWhetherOnOneLine = (element: Element) => {
    const box = element.getBoundingClientRect();
    return Math.round(box.top + box.height / 2);
  };

  it('the page of the page count stays on one line with the four buttons around it', async () => {
    const screen = await render(<div className="w-72">{pagination({ page: 12, total: 1248 })}</div>);
    const page = screen.getByText('12 / 125', { exact: true });
    await expect.element(page).toBeVisible();

    const buttons = ['First page', 'Previous page', 'Next page', 'Last page'].map((name) =>
      screen.getByRole('button', { name }).element(),
    );
    expect(new Set([page.element(), ...buttons].map(verticalMiddleToTellWhetherOnOneLine)).size).toBe(1);
    expect(page.element().getBoundingClientRect().height).toBeLessThan(24);
  });

  it('with less room it wraps into three lines: the range, the buttons, and Rows per page with 100 whole', async () => {
    const screen = await render(<div className="w-56">{pagination({ pageSize: 100, total: 1248 })}</div>);
    const select = screen.getByRole('combobox', { name: 'Rows per page' });
    await expect.element(select).toHaveTextContent('100');

    const label = screen.getByText('Rows per page', { exact: true });
    await expect.element(label).toBeVisible();
    const value = select.getByText('100').element() as HTMLElement;
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
    const lines = [
      screen.getByText('1-100 of 1,248').element(),
      screen.getByRole('button', { name: 'First page' }).element(),
      label.element(),
    ].map(verticalMiddleToTellWhetherOnOneLine);
    expect(lines[0]).toBeLessThan(lines[1]);
    expect(lines[1]).toBeLessThan(lines[2]);
    expect(verticalMiddleToTellWhetherOnOneLine(select.element())).toBe(lines[2]);
  });
});
