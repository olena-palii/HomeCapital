import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { MessageBox } from '../../../src/components/base';
import type { MessageKind } from '../../../src/components/base';

describe('MessageBox', () => {
  it('an error message box is an alert with its title and text, and a success box is a status', async () => {
    const screen = await render(
      <>
        <MessageBox kind="error" title="Import failed">
          3 rows have errors.
        </MessageBox>
        <MessageBox kind="success">All required fields are mapped.</MessageBox>
      </>,
    );

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Import failed3 rows have errors.');
    await expect.element(screen.getByRole('status')).toHaveTextContent('All required fields are mapped.');
  });

  it('each kind is a white box with a left bar and an icon in its color, a dark title, and neutral text', async () => {
    const kinds: MessageKind[] = ['success', 'warning', 'error'];
    const screen = await render(
      <>
        {kinds.map((kind) => (
          <MessageBox key={kind} kind={kind} title={`${kind} title`}>
            {kind} text
          </MessageBox>
        ))}
      </>,
    );
    const look = (kind: MessageKind) => {
      const title = screen.getByText(`${kind} title`).element();
      const box = title.closest('[role]')!;
      const style = getComputedStyle(box);
      const icon = box.querySelector('svg')!;
      return [
        style.backgroundColor,
        style.borderTopColor,
        style.borderLeftWidth,
        style.borderLeftColor,
        getComputedStyle(icon).color,
        [...icon.classList].includes(
          { success: 'lucide-circle-check-big', warning: 'lucide-triangle-alert', error: 'lucide-circle-alert' }[kind],
        ),
        getComputedStyle(title).color,
        getComputedStyle(screen.getByText(`${kind} text`).element()).color,
      ];
    };

    const shared = ['rgb(255, 255, 255)', 'rgb(229, 231, 235)', '4px'];
    expect(kinds.map(look)).toEqual([
      [...shared, 'rgb(22, 163, 74)', 'rgb(22, 163, 74)', true, 'rgb(17, 24, 39)', 'rgb(75, 85, 99)'],
      [...shared, 'rgb(217, 119, 6)', 'rgb(217, 119, 6)', true, 'rgb(17, 24, 39)', 'rgb(75, 85, 99)'],
      [...shared, 'rgb(220, 38, 38)', 'rgb(220, 38, 38)', true, 'rgb(17, 24, 39)', 'rgb(75, 85, 99)'],
    ]);
  });
});
