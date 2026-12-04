import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { ToggleGroup } from '../../../src/components/base';

type Line = 'total' | 'mandatory' | 'regular';

const options = [
  { value: 'total' as const, label: 'Total' },
  { value: 'mandatory' as const, label: 'Mandatory' },
  { value: 'regular' as const, label: 'Regular' },
];

function Single({ onChange }: { onChange: (value: Line) => void }) {
  const [value, setValue] = useState<Line>('total');
  return (
    <ToggleGroup<Line>
      type="single"
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
      options={options}
    />
  );
}

function Multiple({ onChange }: { onChange: (values: Line[]) => void }) {
  const [values, setValues] = useState<Line[]>(['total']);
  return (
    <ToggleGroup<Line>
      type="multiple"
      value={values}
      onChange={(vs) => {
        setValues(vs);
        onChange(vs);
      }}
      options={options}
    />
  );
}

describe('ToggleGroup', () => {
  it('a single group calls onChange with the clicked value, and clicking the selected button keeps it selected', async () => {
    const onChange = vi.fn();
    const screen = await render(<Single onChange={onChange} />);

    await screen.getByRole('radio', { name: 'Regular' }).click();
    await screen.getByRole('radio', { name: 'Regular' }).click();

    expect(onChange.mock.calls).toEqual([['regular']]);
    await expect.element(screen.getByRole('radio', { name: 'Regular' })).toBeChecked();
  });

  it('a multiple group adds and removes clicked values', async () => {
    const onChange = vi.fn();
    const screen = await render(<Multiple onChange={onChange} />);

    await screen.getByRole('button', { name: 'Regular' }).click();
    await screen.getByRole('button', { name: 'Total' }).click();

    expect(onChange.mock.calls).toEqual([[['total', 'regular']], [['regular']]]);
    await expect.element(screen.getByRole('button', { name: 'Regular' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByRole('button', { name: 'Total' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('a button reached with the keyboard draws the focus ring inside, where the joined buttons do not cover it', async () => {
    const screen = await render(<Single onChange={() => {}} />);

    await userEvent.tab();
    await expect.element(screen.getByRole('radio', { name: 'Total' })).toHaveFocus();

    expect(getComputedStyle(document.activeElement!).outlineOffset).toBe('-2px');
  });

  it('with a label shows it above the buttons, marks a required field, and names the group by the label', async () => {
    const screen = await render(
      <ToggleGroup<Line> type="single" label="Line" required value="total" onChange={() => {}} options={options} />,
    );

    await expect.element(screen.getByText('Line *')).toBeVisible();
    const group = screen.getByRole('group', { name: 'Line' });
    await expect.element(group.getByRole('radio', { name: 'Total' })).toBeChecked();
  });

  it('with icons only, a button shows its icon, is named by its label, and still shows as chosen', async () => {
    const Icon = () => <svg data-testid="icon" />;
    const screen = await render(
      <ToggleGroup
        type="single"
        iconOnly
        value="total"
        onChange={() => {}}
        options={options.map((option) => ({ ...option, icon: Icon as never }))}
      />,
    );

    const total = screen.getByRole('radio', { name: 'Total' });
    await expect.element(total).toBeChecked();
    await expect.element(total).toHaveAttribute('data-state', 'on');
    expect(total.element().textContent).toBe('');
    expect(total.element().querySelector('svg')).not.toBeNull();
    await expect.element(screen.getByRole('radio', { name: 'Regular' })).not.toBeChecked();
  });
});
