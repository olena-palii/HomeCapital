import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { useSelection } from '../../../src/layout/useSelection';
import { installShellApi, yearPeriod } from './shell-api';

/** Shows the year list and the selected year of the hook, with buttons that select a year and reload the list. */
function ShowSelection() {
  const selection = useSelection('data/expenses');
  const year = selection.year?.type === 'data' ? selection.year.year : undefined;
  return (
    <div>
      <p>{`Years: ${selection.years.map((period) => period.year).join(', ')}`}</p>
      <p>{`Selected: ${year}`}</p>
      <button type="button" onClick={() => selection.setYear({ type: 'data', year: 2023 })}>
        Select 2023
      </button>
      <button type="button" onClick={() => selection.setYear({ type: 'data', year: 'all' })}>
        Select All
      </button>
      <button type="button" onClick={selection.reloadYears}>
        Reload
      </button>
    </div>
  );
}

/** A `years.list` that answers with the first list, then with the next ones; the last one repeats. */
const yearLists = (...lists: number[][]) => {
  let call = 0;
  return vi.fn(() => Promise.resolve(lists[Math.min(call++, lists.length - 1)].map(yearPeriod)));
};

describe('useSelection.reloadYears', () => {
  it('shows the new year list', async () => {
    installShellApi({ years: { list: yearLists([2023, 2024, 2025], [2023, 2024, 2025, 2026]) } });
    const screen = await render(<ShowSelection />);
    await expect.element(screen.getByText('Years: 2023, 2024, 2025')).toBeVisible();

    await screen.getByRole('button', { name: 'Reload' }).click();

    await expect.element(screen.getByText('Years: 2023, 2024, 2025, 2026')).toBeVisible();
  });

  it('a selected year no longer in the list becomes the latest one', async () => {
    installShellApi({ years: { list: yearLists([2023, 2024, 2025], [2024, 2025]) } });
    const screen = await render(<ShowSelection />);
    await screen.getByRole('button', { name: 'Select 2023' }).click();
    await expect.element(screen.getByText('Selected: 2023')).toBeVisible();

    await screen.getByRole('button', { name: 'Reload' }).click();

    await expect.element(screen.getByText('Years: 2024, 2025')).toBeVisible();
    await expect.element(screen.getByText('Selected: 2025')).toBeVisible();
  });

  it('"All" stays after a reload', async () => {
    installShellApi({ years: { list: yearLists([2023, 2024, 2025], [2024, 2025]) } });
    const screen = await render(<ShowSelection />);
    await screen.getByRole('button', { name: 'Select All' }).click();
    await expect.element(screen.getByText('Selected: all')).toBeVisible();

    await screen.getByRole('button', { name: 'Reload' }).click();

    await expect.element(screen.getByText('Years: 2024, 2025')).toBeVisible();
    await expect.element(screen.getByText('Selected: all')).toBeVisible();
  });

  it('a failed reload keeps the list shown', async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce([2023, 2024, 2025].map(yearPeriod))
      .mockRejectedValue(new Error('database is locked'));
    installShellApi({ years: { list } });
    const screen = await render(<ShowSelection />);
    await expect.element(screen.getByText('Years: 2023, 2024, 2025')).toBeVisible();

    await screen.getByRole('button', { name: 'Reload' }).click();
    await expect.poll(() => list.mock.calls.length).toBe(2);

    await expect.element(screen.getByText('Years: 2023, 2024, 2025')).toBeVisible();
    await expect.element(screen.getByText('Selected: 2025')).toBeVisible();
  });
});
