import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { useRowDrilldown } from '../../../../src/pages/reports/useRowDrilldown';

const ROWS = Array.from({ length: 12 }, (_, index) => `row-${index + 1}`);

/**
 * A table in a short scrolled area, with the buttons a page has: a row toggle, a chart that selects a row, a year
 * switch, and a button that finishes loading the content of the expanded row.
 */
function Harness({ loads = false }: { loads?: boolean }) {
  const [year, setYear] = useState(2025);
  const [loaded, setLoaded] = useState(false);
  const { attach, ...drilldown } = useRowDrilldown(`${year}-USD`, loads ? () => loaded : undefined);
  return (
    <div>
      <button onClick={() => drilldown.toggle('row-2')}>Toggle row 2</button>
      <button onClick={() => drilldown.selectFromChart('row-11')}>Select row 11 in chart</button>
      <button onClick={() => setYear(2024)}>Open 2024</button>
      <button onClick={() => setLoaded(true)}>Finish loading</button>
      <button onClick={drilldown.close}>Close</button>
      <output aria-label="Expanded row">{drilldown.key ?? 'none'}</output>
      <div data-testid="area" style={{ height: 200, overflowY: 'auto' }}>
        <div ref={attach}>
          <table>
            <tbody>
              {ROWS.flatMap((row) => [
                <tr key={row} data-row-key={row} style={{ height: 40 }}>
                  <td>{row}</td>
                </tr>,
                drilldown.key === row ? (
                  <tr key={`${row}-expanded`} data-expanded-key={row}>
                    <td>
                      <div data-testid="content" style={{ height: loads && loaded ? 120 : 20 }} />
                    </td>
                  </tr>
                ) : null,
              ])}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** Whether the bottom of the element is inside the scrolled area. */
function endInSight(element: Element, area: Element): boolean {
  return element.getBoundingClientRect().bottom <= area.getBoundingClientRect().bottom + 1;
}

describe('useRowDrilldown', () => {
  it('expands a row and collapses it when it is toggled again', async () => {
    const screen = await render(<Harness />);

    await screen.getByRole('button', { name: 'Toggle row 2' }).click();
    await expect.element(screen.getByLabelText('Expanded row')).toHaveTextContent('row-2');

    await screen.getByRole('button', { name: 'Toggle row 2' }).click();
    await expect.element(screen.getByLabelText('Expanded row')).toHaveTextContent('none');
  });

  it('closes the expanded row', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'Toggle row 2' }).click();

    await screen.getByRole('button', { name: 'Close' }).click();

    await expect.element(screen.getByLabelText('Expanded row')).toHaveTextContent('none');
  });

  it('does not keep a row expanded for another year', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'Toggle row 2' }).click();

    await screen.getByRole('button', { name: 'Open 2024' }).click();

    await expect.element(screen.getByLabelText('Expanded row')).toHaveTextContent('none');
  });

  it('expands the row a chart selected and scrolls it into sight', async () => {
    const screen = await render(<Harness />);
    const area = screen.getByTestId('area').element();
    expect(area.scrollTop).toBe(0);

    await screen.getByRole('button', { name: 'Select row 11 in chart' }).click();

    await expect.element(screen.getByLabelText('Expanded row')).toHaveTextContent('row-11');
    await expect.poll(() => endInSight(screen.getByTestId('content').element(), area)).toBe(true);
    expect(area.scrollTop).toBeGreaterThan(0);
  });

  it('scrolls to the row a chart selected once more when its content is loaded', async () => {
    const screen = await render(<Harness loads />);
    const area = screen.getByTestId('area').element();
    await screen.getByRole('button', { name: 'Select row 11 in chart' }).click();
    await expect.poll(() => endInSight(screen.getByTestId('content').element(), area)).toBe(true);
    const before = area.scrollTop;

    await screen.getByRole('button', { name: 'Finish loading' }).click();

    await expect.poll(() => area.scrollTop).toBeGreaterThan(before);
    await expect.poll(() => endInSight(screen.getByTestId('content').element(), area)).toBe(true);
  });
});
