import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { ColumnFilter, StepRows } from '../../../src/csv';
import { FilterStep, UploadStep } from '../../../src/components/data';
import type { WizardField } from '../../../src/components/data';
import { StepPreview } from '../../../src/components/data/import/StepPreview';

const csvFile = (name = 'march.csv') => new File(['Date,Amount\n2026-03-01,-1'], name, { type: 'text/csv' });

const dragEvent = (type: string, relatedTarget: EventTarget | null) =>
  new DragEvent(type, { bubbles: true, cancelable: true, relatedTarget });

const afterRender = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('statement import reasons', () => {
  it('the drop area stays highlighted while the drag moves onto its icon or text: dragleave fires on entering a child', async () => {
    const screen = await render(<UploadStep onFile={() => undefined} error={null} onError={() => undefined} />);
    const text = screen.getByText('Drop your CSV file here').element();
    const area = text.parentElement as HTMLElement;

    area.dispatchEvent(dragEvent('dragover', null));
    await expect.poll(() => area.className).toContain('border-primary');
    area.dispatchEvent(dragEvent('dragleave', text));
    await afterRender();

    expect(area.className).toContain('border-primary');
    area.dispatchEvent(dragEvent('dragleave', document.body));
    await expect.poll(() => area.className).not.toContain('border-primary');
  });

  it('the file input is cleared after each pick: picking the same file again fires no change otherwise', async () => {
    const onFile = vi.fn();
    const screen = await render(<UploadStep onFile={onFile} error={null} onError={() => undefined} />);
    const input = screen.getByLabelText('CSV file');

    await userEvent.upload(input, csvFile());

    expect(onFile).toHaveBeenCalledOnce();
    expect((input.element() as HTMLInputElement).value).toBe('');
  });

  it('removing a filter line does not pass the focus of its remove button to the line that takes its place: each line keeps its own key', async () => {
    const rows = [
      ['Kind', 'Memo'],
      ['Card', 'Grocer'],
      ['Fee', 'Card fee'],
    ];
    function Filters() {
      const [filters, setFilters] = useState<ColumnFilter[]>([
        { column: 1, condition: 'contains', text: 'first' },
        { column: 1, condition: 'contains', text: 'second' },
      ]);
      return (
        <FilterStep
          rows={rows}
          onSignChange={() => undefined}
          filters={filters}
          onFiltersChange={setFilters}
          kept={2}
        />
      );
    }
    const screen = await render(<Filters />);
    const first = screen.getByRole('group', { name: 'Filter 1' });

    await first.getByRole('button', { name: 'Remove filter' }).click();

    await expect.element(screen.getByRole('group', { name: 'Filter 2' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('textbox', { name: 'Text' })).toHaveValue('second');
    expect(document.activeElement).not.toBe(
      screen.getByRole('group', { name: 'Filter 1' }).getByRole('button', { name: 'Remove filter' }).element(),
    );
  });

  it('typed values keep a trailing comma while the next value is typed: the line holds its text as typed', async () => {
    function Filters() {
      const [filters, setFilters] = useState<ColumnFilter[]>([{ column: 0, condition: 'one-of', values: [] }]);
      return (
        <FilterStep
          rows={[['Kind']]}
          onSignChange={() => undefined}
          filters={filters}
          onFiltersChange={setFilters}
          kept={0}
          typed
        />
      );
    }
    const screen = await render(<Filters />);
    const values = screen.getByRole('textbox', { name: 'Values' });

    await values.fill('Card, ');

    await expect.element(values).toHaveValue('Card, ');
  });

  it('the amounts of a step preview are asked again only when what they read changes: the step is a new object on every render', async () => {
    const fields: WizardField[] = [
      { key: 'day', label: 'Date', required: true },
      { key: 'sum', label: 'Amount', required: true, amount: true },
      { key: 'fee', label: 'Commission Amount', required: false, commission: true },
    ];
    const stepOf = (): StepRows => ({
      name: 'Operations',
      columns: { Date: 'day', Amount: 'sum', Fee: 'fee' },
      rows: [
        ['Date', 'Amount', 'Fee'],
        ['2026-03-01', '-1010', '10'],
      ],
      positions: [1],
      amount_includes_commission: true,
    });
    const previewAmounts = vi.fn(() => Promise.resolve([-1000]));
    const screen = await render(<StepPreview fields={fields} step={stepOf()} previewAmounts={previewAmounts} />);
    await expect.element(screen.getByText('Commission was deducted from the amount')).toBeInTheDocument();

    await screen.rerender(<StepPreview fields={fields} step={stepOf()} previewAmounts={previewAmounts} />);
    await screen.rerender(<StepPreview fields={fields} step={stepOf()} previewAmounts={previewAmounts} />);

    expect(previewAmounts).toHaveBeenCalledOnce();
  });
});
