import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { PageTitle } from '../../../src/pages/shared/PageTitle';

const titleWithTwoActionsInAreaOfWidth = (width: number) => (
  <div data-testid="area" style={{ width }}>
    <PageTitle
      title="Expenses Comparison"
      actions={
        <>
          <button type="button">Import CSV</button>
          <button type="button">Export CSV</button>
        </>
      }
    />
  </div>
);

describe('PageTitle', () => {
  it('in a narrow working area the title stays on one line and the actions go under it, still on the right', async () => {
    const wide = await render(titleWithTwoActionsInAreaOfWidth(900));
    const oneLine = wide.getByRole('heading', { level: 1 }).element().getBoundingClientRect().height;
    await wide.unmount();

    const screen = await render(titleWithTwoActionsInAreaOfWidth(260));
    const area = screen.getByTestId('area').element().getBoundingClientRect();
    const title = screen.getByRole('heading', { level: 1 }).element().getBoundingClientRect();
    const last = screen.getByRole('button', { name: 'Export CSV' }).element().getBoundingClientRect();

    expect(title.height).toBe(oneLine);
    expect(last.top).toBeGreaterThanOrEqual(title.bottom);
    expect(Math.round(last.right)).toBe(Math.round(area.right));
  });
});
