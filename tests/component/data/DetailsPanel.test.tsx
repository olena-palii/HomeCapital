import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { SearchField } from '../../../src/components/base';
import { DetailsPanel } from '../../../src/components/data';
import type { DetailsPanelProps } from '../../../src/components/data';
import { shownTooltip } from '../tooltip';

/** A panel with defaults for every prop the test does not set. */
function panel(props: Partial<DetailsPanelProps> = {}) {
  return (
    <DetailsPanel
      title="Account Details"
      details={[
        { label: 'Institution', value: 'Monobank' },
        { label: 'Name', value: 'Black' },
      ]}
      relations={[]}
      onClose={vi.fn()}
      {...props}
    />
  );
}

describe('DetailsPanel', () => {
  it('shows its title, a Close button, every detail as a label and a value, an Edit button, and a link per relation', async () => {
    const screen = await render(
      panel({
        onEdit: vi.fn(),
        relations: [
          { key: 'balances', label: '13 balances (UAH, USD)', onOpen: vi.fn() },
          { key: 'dividends', label: '1 dividend', onOpen: vi.fn() },
        ],
      }),
    );

    const aside = screen.getByRole('complementary', { name: 'Account Details' });
    await expect.element(aside.getByRole('heading', { name: 'Account Details' })).toBeVisible();
    await expect.element(aside.getByRole('button', { name: 'Close' })).toBeVisible();
    const terms = [...aside.element().querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    expect(terms).toEqual([
      ['Institution', 'Monobank'],
      ['Name', 'Black'],
    ]);
    await expect.element(aside.getByRole('button', { name: 'Edit' })).toBeVisible();
    const related = aside.getByRole('region', { name: 'Related Records' });
    expect(
      related
        .getByRole('button')
        .elements()
        .map((button) => button.textContent),
    ).toEqual(['13 balances (UAH, USD)', '1 dividend']);
    expect(related.getByText('No relations').elements()).toHaveLength(0);
  });

  it('a value that does not fit is cut with "..." on one line and shown whole as text in a tooltip; one that fits has no tooltip', async () => {
    const long = 'Raiffeisen Bank Aval - Main Savings Account For Every Long Journey';
    const screen = await render(
      panel({
        details: [
          {
            label: 'Account',
            value: (
              <span>
                <b>{long}</b> USD
              </span>
            ),
          },
          // Below the long one, whose tooltip opens above it.
          { label: 'Name', value: 'Black' },
        ],
      }),
    );
    await page.viewport(1280, 800);
    const value = (label: string) =>
      screen.getByText(label, { exact: true }).element().nextElementSibling as HTMLElement;
    await expect.element(screen.getByText('Black')).toBeVisible();

    const cut = value('Account').firstElementChild as HTMLElement;
    expect(getComputedStyle(cut).textOverflow).toBe('ellipsis');
    expect(cut.scrollWidth).toBeGreaterThan(cut.clientWidth);
    expect(value('Account').getBoundingClientRect().height).toBe(value('Name').getBoundingClientRect().height);
    // The name of the value stays whole.
    await expect.element(screen.getByText('Account', { exact: true })).toBeVisible();

    await userEvent.hover(cut);
    await expect.element(await shownTooltip(screen)).toHaveTextContent(`${long} USD`);
    await userEvent.hover(screen.getByText('Black'));
    await expect.poll(() => screen.getByRole('tooltip').elements()).toHaveLength(0);
  });

  it('the names stand in a column as wide as the longest one, and no value starts left of where that column ends', async () => {
    const long = 'Raiffeisen Bank Aval - Main Savings Account For Every Long Journey';
    const screen = await render(
      panel({
        details: [
          { label: 'Date', value: '2025-03-10' },
          { label: 'Description', value: long },
          { label: 'Original Currency', value: 'USD' },
        ],
      }),
    );
    await page.viewport(1280, 800);
    await expect.element(screen.getByText('USD')).toBeVisible();
    const name = (label: string) => screen.getByText(label, { exact: true }).element().getBoundingClientRect();
    const value = (label: string) =>
      (screen.getByText(label, { exact: true }).element().nextElementSibling as HTMLElement).getBoundingClientRect();

    const column = name('Original Currency');
    expect([name('Date').width, name('Description').width]).toEqual([column.width, column.width]);
    // 16px between the names and the values; a short value is at the right edge.
    expect(Math.round(value('Description').left - column.right)).toBe(16);
    expect(value('Date').left).toBe(value('Description').left);
    expect(value('Date').right).toBe(value('Description').right);
  });

  describe('a long text', () => {
    const description =
      'Vanguard FTSE All-World UCITS ETF, accumulating share class, bought through the savings plan of the broker every month.';
    /** The values a reader gets, in order: the line right of a name a long text stands under is not among them. */
    const values = (screen: Awaited<ReturnType<typeof render>>) =>
      screen
        .getByRole('definition')
        .elements()
        .map((dd) => dd.textContent);
    const name = (screen: Awaited<ReturnType<typeof render>>, label: string) =>
      screen.getByText(label, { exact: true }).element().getBoundingClientRect();
    /** The value a reader gets for a name. */
    const value = (screen: Awaited<ReturnType<typeof render>>, label: string) =>
      [...screen.getByText(label, { exact: true }).element().parentElement!.querySelectorAll('dd')].find(
        (dd) => !dd.hasAttribute('aria-hidden'),
      )!;

    it('that fits stands right of its name on one line, as any other value', async () => {
      const screen = await render(
        panel({
          details: [
            { label: 'Ticker', value: 'VWCE' },
            { label: 'Name', value: 'Vanguard All-World', longText: true },
          ],
        }),
      );
      await page.viewport(1280, 800);
      await expect.element(screen.getByText('Vanguard All-World')).toBeVisible();

      expect(values(screen)).toEqual(['VWCE', 'Vanguard All-World']);
      const shown = value(screen, 'Name').getBoundingClientRect();
      const ticker = value(screen, 'Ticker').getBoundingClientRect();
      expect([shown.top, shown.right, shown.height]).toEqual([name(screen, 'Name').top, ticker.right, ticker.height]);
    });

    it('that does not fit stands under its name, 4px below it, across the whole width, aligned left, whole on as many lines as it needs, without a tooltip', async () => {
      const screen = await render(
        panel({
          details: [
            { label: 'Ticker', value: 'VWCE' },
            { label: 'Description', value: description, longText: true },
            { label: 'Asset Class', value: 'Equity' },
          ],
        }),
      );
      await page.viewport(1280, 800);
      await expect.poll(() => values(screen)).toEqual(['VWCE', description, 'Equity']);

      const label = name(screen, 'Description');
      const shown = value(screen, 'Description');
      const box = shown.getBoundingClientRect();
      expect([Math.round(box.top - label.bottom), box.left, box.right]).toEqual([
        4,
        label.left,
        value(screen, 'Ticker').getBoundingClientRect().right,
      ]);
      expect(box.height).toBeGreaterThan(label.height * 2);
      expect(getComputedStyle(shown).textAlign).toBe('start');
      // The line right of the name stays empty to the eye.
      const right = screen.getByText('Description', { exact: true }).element().nextElementSibling as HTMLElement;
      expect([right.getAttribute('aria-hidden'), getComputedStyle(right).visibility]).toEqual(['true', 'hidden']);

      await userEvent.hover(shown);
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(screen.getByRole('tooltip').elements()).toHaveLength(0);
    });

    it('with line breaks stands under its name and keeps them, even when it is short', async () => {
      const screen = await render(panel({ details: [{ label: 'Note', value: 'Line one\nLine two', longText: true }] }));
      await page.viewport(1280, 800);
      await expect.poll(() => screen.getByRole('definition').elements()[0]?.previousElementSibling?.tagName).toBe('DD');

      const label = name(screen, 'Note');
      const box = value(screen, 'Note').getBoundingClientRect();
      expect([box.left, Math.round(box.height)]).toEqual([label.left, Math.round(label.height * 2)]);
    });

    it('under its name comes back right of it when the panel grows wide enough for it', async () => {
      const screen = await render(panel({ details: [{ label: 'Description', value: description, longText: true }] }));
      await page.viewport(1280, 800);
      await expect.poll(() => screen.getByRole('definition').elements()[0]?.previousElementSibling?.tagName).toBe('DD');

      try {
        document.documentElement.style.setProperty('--details-width', '1200px');
        await expect
          .poll(() => screen.getByRole('definition').elements()[0]?.previousElementSibling?.tagName)
          .toBe('DT');
        expect(values(screen)).toEqual([description]);
        expect(value(screen, 'Description').getBoundingClientRect().top).toBe(name(screen, 'Description').top);
      } finally {
        document.documentElement.style.removeProperty('--details-width');
      }
    });
  });

  it('lies over the right side from the header to the bottom, 400px wide in a wide window and down to 360px in a narrow one', async () => {
    const screen = await render(panel());
    await page.viewport(1280, 800);
    const style = () => getComputedStyle(screen.getByRole('complementary').element());
    expect([style().position, style().top, style().right, style().bottom, style().width]).toEqual([
      'fixed',
      '56px',
      '0px',
      '0px',
      '400px',
    ]);
    // 32% of the width of the window between the two.
    await page.viewport(1200, 800);
    expect(style().width).toBe('384px');
    await page.viewport(1000, 800);
    expect(style().width).toBe('360px');
  });

  it('shows No relations in faint text when the record has none, and nothing while they load', async () => {
    const screen = await render(panel());
    const none = screen.getByText('No relations');
    await expect.element(none).toBeVisible();
    expect(getComputedStyle(none.element()).color).toBe('rgb(136, 144, 156)');
    expect(screen.getByRole('button', { name: 'Edit' }).elements()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Delete' }).elements()).toHaveLength(0);

    await screen.rerender(panel({ relations: undefined }));
    expect(screen.getByText('No relations').elements()).toHaveLength(0);
  });

  it('X and Esc close the panel; Edit and a relation link call their handlers', async () => {
    const onClose = vi.fn();
    const onEdit = vi.fn();
    const onOpen = vi.fn();
    const onDelete = vi.fn();
    const screen = await render(
      panel({ onClose, onEdit, onDelete, relations: [{ key: 'balances', label: '2 balances', onOpen }] }),
    );

    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('button', { name: 'Delete' }).click();
    await screen.getByRole('button', { name: '2 balances' }).click();
    expect([onEdit, onDelete, onOpen, onClose].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1, 0]);
    // Delete is a danger button, after Edit.
    expect(getComputedStyle(screen.getByRole('button', { name: 'Delete' }).element()).backgroundColor).toBe(
      tokenColor('danger'),
    );

    await screen.getByRole('button', { name: 'Close' }).click();
    await userEvent.keyboard('{Escape}');
    expect(onClose.mock.calls.length).toBe(2);
  });

  it('Esc in a search field with text clears the search and keeps the panel open; a second Esc closes it', async () => {
    const onClose = vi.fn();
    const screen = await render(
      <>
        <SearchField value="" onChange={vi.fn()} />
        {panel({ onClose })}
      </>,
    );
    const field = screen.getByRole('textbox', { name: 'Search' });

    await userEvent.type(field, 'food');
    await userEvent.keyboard('{Escape}');
    await expect.element(field).toHaveValue('');
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('its X is the close button of a dialog: a faint 20px icon without a background; the line over Related Records spans the panel', async () => {
    const screen = await render(panel());
    const close = screen.getByRole('button', { name: 'Close' }).element();
    await userEvent.hover(close);
    const style = getComputedStyle(close);
    expect([style.height, style.backgroundColor, getComputedStyle(close.querySelector('svg')!).width]).toEqual([
      '28px',
      'rgba(0, 0, 0, 0)',
      '20px',
    ]);
    const related = screen.getByRole('region', { name: 'Related Records' }).element();
    expect([related.getBoundingClientRect().width, getComputedStyle(related).borderTopWidth]).toEqual([
      // The whole panel but its 1px border on the left.
      screen.getByRole('complementary').element().getBoundingClientRect().width - 1,
      '1px',
    ]);
  });

  it('Esc leaves the panel of a page kept out of sight as it is', async () => {
    const onClose = vi.fn();
    await render(<div inert>{panel({ onClose })}</div>);
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows each history entry with its file name, time, and operation', async () => {
    const screen = await render(
      panel({
        history: [
          { key: '2', title: 'april.csv', time: '2026-04-02 09:15', operation: 'Changed', changes: [] },
          { key: '1', title: 'march.csv', time: '2026-03-31 18:40', operation: 'Created', changes: [] },
        ],
      }),
    );
    const history = screen.getByRole('region', { name: 'History' });
    await expect.element(history.getByRole('heading', { name: 'History' })).toBeVisible();
    expect(
      history
        .getByRole('listitem')
        .elements()
        .map((item) => [...item.querySelectorAll('[data-part]')].map((part) => part.textContent)),
    ).toEqual([
      ['april.csv', '2026-04-02 09:15', 'Changed'],
      ['march.csv', '2026-03-31 18:40', 'Created'],
    ]);
  });

  it('shows each written field as its name with the value before and after', async () => {
    const screen = await render(
      panel({
        history: [
          {
            key: '2',
            title: 'april.csv',
            time: '2026-04-02 09:15',
            operation: 'Changed',
            changes: [
              { field: 'Amount', before: '10.00', after: '11.00' },
              { field: 'Bank Category', before: null, after: '5411' },
            ],
          },
        ],
      }),
    );
    const entry = screen.getByRole('region', { name: 'History' }).getByRole('listitem');
    expect(
      entry
        .getByRole('listitem')
        .elements()
        .map((line) => line.textContent),
    ).toEqual(['Amount: 10.00 => 11.00', 'Bank Category => 5411']);
  });

  it('shows no history section without entries', async () => {
    const screen = await render(panel({ history: [] }));
    await expect.element(screen.getByRole('heading', { name: 'Account Details' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'History' }).elements()).toHaveLength(0);
  });

  it('History is the last section, after those of the page', async () => {
    const screen = await render(
      panel({
        history: [{ key: '1', title: 'march.csv', time: '2026-03-31 18:40', operation: 'Created', changes: [] }],
        children: <section aria-label="Linked Records" />,
      }),
    );
    const sections = screen
      .getByRole('complementary', { name: 'Account Details' })
      .getByRole('region')
      .elements()
      .map((section) => section.getAttribute('aria-label'));
    expect(sections).toEqual(['Related Records', 'Linked Records', 'History']);
  });
});
