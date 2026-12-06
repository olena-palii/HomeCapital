import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ReportSection } from '../../../src/components/reports';
import type { ReportData, ReportSectionProps } from '../../../src/components/reports';

type Data = { total: number };

/** A ReportSection with defaults for every prop the test does not set. */
function section(props: Partial<ReportSectionProps<Data>> = {}) {
  return (
    <ReportSection<Data>
      title="Expense Summary"
      data={{ status: 'ready', data: { total: 42 } } satisfies ReportData<Data>}
      empty="No data available for 2025"
      minHeight={180}
      {...props}
    >
      {(data) => <p>Total is {data.total}</p>}
    </ReportSection>
  );
}

/** Height of the section under its title row and the 16px after it. */
function contentHeight(container: HTMLElement): number {
  const section = container.querySelector('section')!.getBoundingClientRect();
  const row = container.querySelector('h2')!.parentElement!.getBoundingClientRect();
  return section.bottom - row.bottom - 16;
}

describe('ReportSection', () => {
  it('a ready section shows its title and the content made from its data', async () => {
    const screen = await render(section());

    await expect.element(screen.getByRole('heading', { name: 'Expense Summary' })).toBeVisible();
    await expect.element(screen.getByText('Total is 42')).toBeVisible();
  });

  it('the title is Heading text, the content starts 16px under the title row, and the section has no border', async () => {
    const screen = await render(section({ exportAs: 'csv' }));

    const heading = screen.getByRole('heading', { name: 'Expense Summary' }).element();
    const content = screen.getByText('Total is 42').element();
    const row = heading.parentElement!;
    const style = getComputedStyle(heading);
    const box = getComputedStyle(heading.closest('section')!);
    expect({
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      color: style.color,
      gap: content.getBoundingClientRect().top - row.getBoundingClientRect().bottom,
      border: box.borderTopWidth,
    }).toEqual({ fontSize: '18px', fontWeight: '600', color: 'rgb(55, 65, 81)', gap: 16, border: '0px' });
  });

  it('with exportAs the title row ends with a Secondary export button with a Download icon that calls onExport', async () => {
    const onExport = vi.fn();
    const screen = await render(
      <div>
        {section({ title: 'Expenses', exportAs: 'png', onExport })}
        {section({ title: 'Expense Summary', exportAs: 'csv' })}
      </div>,
    );

    const png = screen.getByRole('button', { name: 'Export PNG' });
    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeVisible();
    const button = png.element();
    const row = screen.getByRole('heading', { name: 'Expenses' }).element().parentElement!;
    expect({
      right: button.getBoundingClientRect().right,
      icon: button.querySelector('svg')!.classList.contains('lucide-download'),
      background: getComputedStyle(button).backgroundColor,
      border: getComputedStyle(button).borderTopWidth,
    }).toEqual({
      right: row.getBoundingClientRect().right,
      icon: true,
      background: 'rgb(255, 255, 255)',
      border: '1px',
    });

    await png.click();
    expect(onExport).toHaveBeenCalledOnce();
  });

  it('without exportAs there is no export button', async () => {
    const screen = await render(section());

    await expect.element(screen.getByText('Total is 42')).toBeVisible();
    expect(screen.getByRole('button').elements()).toHaveLength(0);
  });

  it('an empty section shows its empty text in an area minHeight high, and its export button is disabled', async () => {
    const screen = await render(section({ data: { status: 'empty' }, exportAs: 'png' }));

    const text = screen.getByText('No data available for 2025');
    await expect.element(text).toBeVisible();
    expect(screen.getByText('Total is 42').elements()).toHaveLength(0);
    expect(contentHeight(screen.container)).toBe(180);
    await expect.element(screen.getByRole('button', { name: 'Export PNG' })).toBeDisabled();
  });

  it('a failed section shows a danger CircleAlert and "Could not load the report" minHeight high, and its export button is disabled', async () => {
    const screen = await render(section({ data: { status: 'error' }, exportAs: 'csv' }));

    const text = screen.getByText('Could not load the report');
    await expect.element(text).toBeVisible();
    const icon = screen.container.querySelector('svg.lucide-circle-alert')!;
    expect({ text: getComputedStyle(text.element()).color, icon: getComputedStyle(icon).color }).toEqual({
      text: tokenColor('danger'),
      icon: tokenColor('danger'),
    });
    expect(screen.getByText('No data available for 2025').elements()).toHaveLength(0);
    expect(contentHeight(screen.container)).toBe(180);
    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('on the first load the area is minHeight high and empty, and a spinner shows in its middle only after 300 ms', async () => {
    const screen = await render(section({ data: { status: 'loading' } }));

    await expect.element(screen.getByRole('heading', { name: 'Expense Summary' })).toBeVisible();
    expect(contentHeight(screen.container)).toBe(180);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.getByRole('status').elements()).toHaveLength(0);
    expect(screen.getByText('No data available for 2025').elements()).toHaveLength(0);

    const spinner = screen.getByRole('status', { name: 'Loading' });
    await expect.element(spinner).toBeVisible();
    const box = spinner.element().getBoundingClientRect();
    const frame = screen.container.querySelector('section')!.getBoundingClientRect();
    expect(Math.round(box.top + box.height / 2)).toBe(Math.round(frame.bottom - 90));
    expect(Math.round(box.left + box.width / 2)).toBe(Math.round(frame.left + frame.width / 2));
  });

  it('on a reload the previous content stays, and after 300 ms fades to 50%, ignores the pointer, and has a spinner over it', async () => {
    const screen = await render(section({ data: { status: 'loading', previous: { total: 7 } }, exportAs: 'csv' }));

    const previous = screen.getByText('Total is 7');
    await expect.element(previous).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    // The faded box is the nearest ancestor of the content with an opacity below 1.
    const faded = () => {
      for (let node: Element | null = previous.element(); node; node = node.parentElement) {
        if (getComputedStyle(node).opacity !== '1') return node;
      }
      return null;
    };
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(faded()).toBeNull();

    const spinner = screen.getByRole('status', { name: 'Loading' });
    await expect.element(spinner).toBeVisible();
    expect({
      opacity: getComputedStyle(faded()!).opacity,
      pointer: getComputedStyle(previous.element()).pointerEvents,
    }).toEqual({
      opacity: '0.5',
      pointer: 'none',
    });
    const box = spinner.element().getBoundingClientRect();
    const content = previous.element().getBoundingClientRect();
    expect(Math.round(box.top + box.height / 2)).toBe(Math.round(content.top + content.height / 2));
  });

  it('Export calls onExport with the node of the content', async () => {
    const onExport = vi.fn<(node: HTMLElement) => void>();
    const screen = await render(section({ exportAs: 'png', onExport }));

    await screen.getByRole('button', { name: 'Export PNG' }).click();

    expect(onExport).toHaveBeenCalledOnce();
    expect(onExport.mock.calls[0][0].textContent).toBe('Total is 42');
  });

  it('while exporting the export button is disabled', async () => {
    const screen = await render(section({ exportAs: 'csv', exporting: true }));

    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    await screen.rerender(section({ exportAs: 'csv', exporting: false }));
    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
  });

  it('while the content is faded under the spinner, Export is disabled and the content takes no focus', async () => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const screen = await render(section({ data: { status: 'loading', previous: { total: 42 } }, exportAs: 'png' }));
    const exportButton = screen.getByRole('button', { name: 'Export PNG' });
    const content = () => screen.getByText('Total is 42').element().parentElement!;

    // The spinner shows from 300 ms, at least until 700 ms; the data arrives at 400 ms.
    await wait(400);
    expect(screen.getByRole('status').elements()).toHaveLength(1);
    expect(content().hasAttribute('inert')).toBe(true);
    await screen.rerender(section({ data: { status: 'ready', data: { total: 42 } }, exportAs: 'png' }));
    await wait(100);
    expect([(exportButton.element() as HTMLButtonElement).disabled, content().hasAttribute('inert')]).toEqual([
      true,
      true,
    ]);

    await expect.element(exportButton).toBeEnabled();
    expect(content().hasAttribute('inert')).toBe(false);
  });

  it('shows subtitle below the heading in muted caption text', async () => {
    const screen = await render(section({ subtitle: 'Top 10 categories by total' }));

    const heading = screen.getByRole('heading', { name: 'Expense Summary' }).element();
    const subtitle = screen.getByText('Top 10 categories by total');
    await expect.element(subtitle).toBeVisible();
    const style = getComputedStyle(subtitle.element());
    expect({
      fontSize: style.fontSize,
      color: style.color,
      below: subtitle.element().getBoundingClientRect().top >= heading.getBoundingClientRect().bottom,
    }).toEqual({ fontSize: '12px', color: 'rgb(100, 108, 120)', below: true });
  });

  it('renders controls in the title row next to the export button and excludes them from the capture node', async () => {
    const onExport = vi.fn<(node: HTMLElement) => void>();
    const screen = await render(
      section({
        exportAs: 'png',
        onExport,
        controls: <button type="button">Ranked</button>,
      }),
    );

    const ranked = screen.getByRole('button', { name: 'Ranked' });
    const exportButton = screen.getByRole('button', { name: 'Export PNG' });
    await expect.element(ranked).toBeVisible();
    expect(ranked.element().getBoundingClientRect().right).toBeLessThan(
      exportButton.element().getBoundingClientRect().left,
    );

    await exportButton.click();

    expect(onExport).toHaveBeenCalledOnce();
    const captured = onExport.mock.calls[0][0];
    expect(captured.textContent).toBe('Total is 42');
    expect(captured.contains(ranked.element())).toBe(false);
  });

  it('keeps the section title on 1 line and wraps controls to the next line when space is tight', async () => {
    const screen = await render(
      <div style={{ width: 380 }}>
        {section({
          title: 'Expenses by Category',
          exportAs: 'png',
          controls: <div style={{ width: 180 }}>Controls</div>,
        })}
      </div>,
    );

    const heading = screen.getByRole('heading', { name: 'Expenses by Category' }).element();
    const exportBtn = screen.getByRole('button', { name: 'Export PNG' }).element();
    const containerRect = heading.closest('section')!.getBoundingClientRect();
    const lineHeight = parseFloat(getComputedStyle(heading).lineHeight);
    expect(heading.getBoundingClientRect().height).toBeLessThanOrEqual(lineHeight * 1.2);
    expect(exportBtn.getBoundingClientRect().top).toBeGreaterThan(heading.getBoundingClientRect().bottom);
    expect(Math.abs(exportBtn.getBoundingClientRect().right - containerRect.right)).toBeLessThanOrEqual(1);
  });
});
