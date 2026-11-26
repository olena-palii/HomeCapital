import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { DonutChart } from '../../../src/components/reports';
import type { DonutChartProps, DonutSlice } from '../../../src/components/reports';
import { shownTooltip } from '../tooltip';

const slices: DonutSlice[] = [
  { key: '1', name: 'Bills', color: '#2563eb', amount: 17280, share: 52 },
  { key: '2', name: 'Groceries', color: '#dc2626', amount: 7480.5, share: 22.5 },
  { key: '3', name: 'Software', color: '#ea580c', amount: 700.67, share: 2.1 },
];

/** A DonutChart with defaults for every prop the test does not set. */
function donut(props: Partial<DonutChartProps> = {}) {
  return <DonutChart slices={slices} total={33231.42} currencySymbol="€" {...props} />;
}

/** The sectors of the donut, in drawing order. */
function sectors(container: HTMLElement): SVGPathElement[] {
  return [...container.querySelectorAll<SVGPathElement>('.recharts-pie-sector path')];
}

describe('DonutChart', () => {
  // The page is shared with the tests before: a mouse left over the place of the donut would open its tooltip.
  beforeEach(async () => {
    await page.elementLocator(document.body).hover({ position: { x: 1, y: 1 } });
  });

  it('draws one sector per slice and lists each slice name in its legend', async () => {
    const screen = await render(donut());

    await expect.element(screen.getByRole('listitem').first()).toBeVisible();
    expect(sectors(screen.container)).toHaveLength(3);
    expect(
      screen
        .getByRole('listitem')
        .elements()
        .map((item) => item.textContent),
    ).toEqual([
      expect.stringContaining('Bills'),
      expect.stringContaining('Groceries'),
      expect.stringContaining('Software'),
    ]);
  });

  it('legend rows are in slice order, each with a dot of the slice color, the name in text, compact amount in text, and the share in text-muted', async () => {
    const screen = await render(donut());

    await expect.element(screen.getByRole('listitem').first()).toBeVisible();
    const color = (element: Element) => getComputedStyle(element).color;
    const rows = screen
      .getByRole('listitem')
      .elements()
      .map((item) => {
        const [name, amount, share] = [...item.querySelectorAll('span:not([data-dot])')];
        return {
          dot: getComputedStyle(item.querySelector('[data-dot]')!).backgroundColor,
          name: `${name.textContent} ${color(name)}`,
          amount: `${amount.textContent} ${color(amount)}`,
          share: `${share.textContent} ${color(share)}`,
        };
      });
    expect(rows).toEqual([
      {
        dot: 'rgb(37, 99, 235)',
        name: 'Bills rgb(55, 65, 81)',
        amount: '17.3k € rgb(55, 65, 81)',
        share: '52.0% rgb(107, 114, 128)',
      },
      {
        dot: 'rgb(220, 38, 38)',
        name: 'Groceries rgb(55, 65, 81)',
        amount: '7.5k € rgb(55, 65, 81)',
        share: '22.5% rgb(107, 114, 128)',
      },
      {
        dot: 'rgb(234, 88, 12)',
        name: 'Software rgb(55, 65, 81)',
        amount: '701 € rgb(55, 65, 81)',
        share: '2.1% rgb(107, 114, 128)',
      },
    ]);
  });

  it('a long name is cut with "..." and does not push the share out of its column', async () => {
    const long = 'Home maintenance, repairs, and garden supplies for the summer house';
    const screen = await render(
      <div style={{ width: 700 }}>{donut({ slices: [{ ...slices[0], name: long }, slices[1]] })}</div>,
    );

    await expect.element(screen.getByText(long)).toBeInTheDocument();
    const item = screen.getByRole('listitem').first().element();
    const name = screen.getByText(long).element();
    const share = screen.getByText('52.0%').element();
    expect(getComputedStyle(name).textOverflow).toBe('ellipsis');
    expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
    expect(share.getBoundingClientRect().right).toBeLessThanOrEqual(item.getBoundingClientRect().right);
    expect(item.getBoundingClientRect().height).toBeLessThan(30);
  });

  it('hovering a cut legend name shows the whole name in a tooltip; a name that fits has none', async () => {
    const long = 'Home maintenance, repairs, and garden supplies for the summer house';
    const screen = await render(
      <div className="p-16" style={{ width: 700 }}>
        {donut({ slices: [{ ...slices[0], name: long }, slices[1]] })}
      </div>,
    );

    await screen.getByText(long).hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent(long);

    // Radix decides on the next pointer move whether the pointer left for good; a real mouse sends many moves.
    await screen.getByText('Groceries').hover();
    await screen.getByText('Groceries').hover({ position: { x: 1, y: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument();
  });

  it('the center shows the total in compact form with the symbol, Numeric regular, text, and 100.0% below it', async () => {
    const screen = await render(donut({ total: 1222776.45, currencySymbol: '$' }));

    const center = screen.getByText('1.22M $');
    const centerShare = screen.getByText('100.0%');
    await expect.element(center).toBeVisible();
    await expect.element(centerShare).toBeVisible();
    const style = getComputedStyle(center.element());
    expect({ color: style.color, weight: style.fontWeight, mono: style.fontFamily.includes('JetBrains Mono') }).toEqual(
      {
        color: 'rgb(55, 65, 81)',
        weight: '400',
        mono: true,
      },
    );
    const hole = sectors(screen.container)[0].closest('svg')!.getBoundingClientRect();
    const centerBox = center.element().parentElement!.getBoundingClientRect();
    expect(Math.abs(centerBox.left + centerBox.width / 2 - (hole.left + hole.width / 2))).toBeLessThan(2);
    expect(Math.abs(centerBox.top + centerBox.height / 2 - (hole.top + hole.height / 2))).toBeLessThan(2);
  });

  it('sectors are filled with the slice colors and separated by a 2px surface stroke', async () => {
    const screen = await render(donut());

    await expect.element(screen.getByRole('listitem').first()).toBeVisible();
    expect(
      sectors(screen.container).map((sector) => {
        const style = getComputedStyle(sector);
        return [style.fill, style.stroke, style.strokeWidth];
      }),
    ).toEqual([
      ['rgb(37, 99, 235)', 'rgb(255, 255, 255)', '2px'],
      ['rgb(220, 38, 38)', 'rgb(255, 255, 255)', '2px'],
      ['rgb(234, 88, 12)', 'rgb(255, 255, 255)', '2px'],
    ]);
  });

  it('a single slice has no separating stroke, so the ring shows no seam', async () => {
    const screen = await render(donut({ slices: [{ ...slices[0], share: 100 }] }));

    await expect.element(screen.getByRole('listitem').first()).toBeVisible();
    expect(getComputedStyle(sectors(screen.container)[0]).strokeWidth).toBe('0px');
  });

  it('hovering a sector shows its name with a dot, its amount, and its share; leaving the chart hides it', async () => {
    const screen = await render(
      <div>
        {donut()}
        <p>elsewhere</p>
      </div>,
    );

    await expect.element(screen.getByRole('listitem').first()).toBeVisible();
    await page.elementLocator(sectors(screen.container)[2]).hover();
    const tooltip = page.getByText('Amount: 700.67 €');
    await expect.element(tooltip).toBeVisible();
    const box = tooltip.element().closest('ul')!.parentElement!;
    expect(box.textContent).toBe('SoftwareAmount: 700.67 €Share: 2.1%');
    expect(getComputedStyle(box.querySelector('p [data-dot]')!).backgroundColor).toBe('rgb(234, 88, 12)');

    await screen.getByText('elsewhere').hover();
    await expect.element(page.getByText('Amount: 700.67 €')).not.toBeInTheDocument();
  });

  it('a tooltip over the center covers the total, which does not show through it', async () => {
    const screen = await render(<div style={{ width: 1200 }}>{donut()}</div>);
    const center = screen.getByText('33.2k €');
    await expect.element(center).toBeVisible();

    // The tooltip and the center text ignore the pointer, and elementFromPoint skips what ignores it.
    const centerEl = center.element();
    // Upper left of the hole, on the first slice: the tooltip opens right and down of the pointer, over the center.
    const svg = sectors(screen.container)[0].closest('svg')!;
    const size = svg.getBoundingClientRect().width;
    const offset = (size * 0.47) / 2 / Math.SQRT2;
    await page.elementLocator(svg).hover({ position: { x: size / 2 - offset, y: size / 2 - offset } });
    await expect.element(page.getByText('Amount: 17,280.00 €')).toBeVisible();

    const wrapper = screen.container.querySelector<HTMLElement>('.recharts-tooltip-wrapper')!;
    wrapper.style.pointerEvents = 'auto';
    centerEl.parentElement!.style.pointerEvents = 'auto';
    const text = centerEl.getBoundingClientRect();
    const box = page.getByText('Amount: 17,280.00 €').element().closest('ul')!.parentElement!.getBoundingClientRect();
    const overlap = {
      left: Math.max(text.left, box.left),
      right: Math.min(text.right, box.right),
      top: Math.max(text.top, box.top),
      bottom: Math.min(text.bottom, box.bottom),
    };
    expect(overlap.right > overlap.left && overlap.bottom > overlap.top).toBe(true);
    const top = document.elementFromPoint((overlap.left + overlap.right) / 2, (overlap.top + overlap.bottom) / 2)!;
    expect(wrapper.contains(top)).toBe(true);
    await page.elementLocator(document.body).hover({ position: { x: 1, y: 1 } });
  });

  it('from 640px wide the donut and the legend sit side by side; narrower, the legend is under the donut', async () => {
    const place = async (width: number) => {
      const screen = await render(<div style={{ width }}>{donut()}</div>);
      await expect.element(screen.getByRole('listitem').first()).toBeVisible();
      const donutBox = sectors(screen.container)[0].closest('svg')!.getBoundingClientRect();
      const legendBox = screen.getByRole('list').element().getBoundingClientRect();
      await screen.unmount();
      return legendBox.left >= donutBox.right ? 'side by side' : legendBox.top >= donutBox.bottom ? 'under' : 'other';
    };

    expect([await place(900), await place(640), await place(639), await place(400)]).toEqual([
      'side by side',
      'side by side',
      'under',
      'under',
    ]);
  });

  it('the donut is 180px to 260px across, centered in its column, the center text 11.7px to 18px and inside the hole', async () => {
    const measure = async (width: number) => {
      const screen = await render(<div style={{ width }}>{donut({ total: 999990000, currencySymbol: 'Kč' })}</div>);
      const center = screen.getByText('999.99M Kč');
      await expect.element(center).toBeVisible();
      // Measured in the bundled font, not in a fallback shown while it loads.
      await document.fonts.ready;
      const svg = sectors(screen.container)[0].closest('svg')!.getBoundingClientRect();
      const text = center.element().getBoundingClientRect();
      const column = screen.container.firstElementChild!.getBoundingClientRect();
      const font = getComputedStyle(center.element());
      const fontSize = parseFloat(font.fontSize);
      // Shown when the check fails, so a failure on another system tells what it measured.
      const details = `text ${text.width.toFixed(1)}x${text.height.toFixed(1)} in ${font.fontSize} ${font.fontFamily}, hole ${(svg.width * 0.45).toFixed(1)}`;
      await screen.unmount();
      const measured = {
        size: Math.round(svg.width),
        font: Math.round(fontSize * 10) / 10,
        // Side by side the donut is in the left of two columns 24px apart; stacked, the column is the whole width.
        centered:
          Math.abs(svg.left + svg.width / 2 - (column.left + (width >= 640 ? (width - 24) / 4 : width / 2))) < 1,
        // The text box fits in the hole when its corners are inside the inner circle.
        fits: Math.hypot(text.width / 2, text.height / 2) <= (svg.width * 0.45) / 2,
      };
      return { measured, details };
    };

    // On Linux, Chromium rounds the advance of each glyph to whole pixels, so the text there is a little wider.
    for (const [width, size, fontSize] of [
      [1200, 260, 18],
      [640, 216, 14.5],
      [200, 180, 11.7],
    ]) {
      const { measured, details } = await measure(width);
      expect(measured, details).toEqual({ size, font: fontSize, centered: true, fits: true });
    }
  });

  it('hovering a legend item or sector dims others and updates the center readout to that slice', async () => {
    const screen = await render(
      <div>
        {donut()}
        <p>elsewhere</p>
      </div>,
    );

    await expect.element(screen.getByRole('listitem').first()).toBeVisible();
    await screen.getByText('Groceries').hover();

    expect(sectors(screen.container).map((s) => getComputedStyle(s).fillOpacity)).toEqual(['0.3', '1', '0.3']);
    expect(
      screen
        .getByRole('listitem')
        .elements()
        .map((li) => getComputedStyle(li).opacity),
    ).toEqual(['0.45', '1', '0.45']);
    await expect.element(screen.getByText('7.5k €', { exact: true }).first()).toBeVisible();

    const centerBox = screen.container.querySelector('.pointer-events-none.absolute.inset-0')!;
    expect(centerBox.textContent).toBe('7.5k €22.5%');

    await screen.getByText('elsewhere').hover();
    expect(centerBox.textContent).toBe('33.2k €100.0%');
    expect(sectors(screen.container).map((s) => getComputedStyle(s).fillOpacity)).toEqual(['1', '1', '1']);
    expect(
      screen
        .getByRole('listitem')
        .elements()
        .map((li) => getComputedStyle(li).opacity),
    ).toEqual(['1', '1', '1']);

    await page.elementLocator(sectors(screen.container)[2]).hover();
    expect(centerBox.textContent).toBe('701 €2.1%');
    const legendItems = [...screen.container.querySelectorAll('ul')]
      .find((ul) => ul.textContent?.includes('Bills'))!
      .querySelectorAll('li');
    expect([...legendItems].map((li) => getComputedStyle(li).opacity)).toEqual(['0.45', '0.45', '1']);
  });

  it('shows Other (N) when otherSlices is provided and ignores clicks on it', async () => {
    const otherSlices: DonutSlice[] = [
      { key: '10', name: 'Travel', color: '#16a34a', amount: 1000, share: 3 },
      { key: '11', name: 'Gifts', color: '#9333ea', amount: 500, share: 1.5 },
    ];
    const withOther: DonutSlice[] = [
      ...slices,
      { key: 'other', name: 'Other', color: '#8b929c', amount: 1500, share: 4.5 },
    ];
    const onSelectSlice = vi.fn();
    const screen = await render(donut({ slices: withOther, otherSlices, onSelectSlice }));

    const otherLabel = screen.getByText('Other (2)');
    await expect.element(otherLabel).toBeVisible();
    await expect.element(screen.getByRole('button', { name: /Other \(2\)/ })).not.toBeInTheDocument();

    await otherLabel.click();
    await page.elementLocator(sectors(screen.container)[3]).click();
    expect(onSelectSlice).not.toHaveBeenCalled();
    await expect.element(screen.getByText('Travel')).not.toBeInTheDocument();
  });

  it('calls onSelectSlice when clicking a non-Other legend item or sector', async () => {
    const onSelectSlice = vi.fn();
    const screen = await render(donut({ onSelectSlice }));

    await expect.element(screen.getByRole('listitem').first()).toBeVisible();
    await screen.getByRole('button', { name: /Bills/ }).click();
    expect(onSelectSlice).toHaveBeenCalledTimes(1);
    expect(onSelectSlice).toHaveBeenCalledWith('1');

    await page.elementLocator(sectors(screen.container)[1]).click();
    expect(onSelectSlice).toHaveBeenCalledTimes(2);
    expect(onSelectSlice).toHaveBeenLastCalledWith('2');
  });
});
