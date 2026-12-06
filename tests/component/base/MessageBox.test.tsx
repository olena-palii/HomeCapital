import { tokenColor } from '../token-color';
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

  it('each kind is a box with a soft background and a border in its color, a left bar and an icon in its color, and its title and text in a darker shade', async () => {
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

    expect(kinds.map(look)).toEqual([
      [
        tokenColor('success-soft'),
        tokenColor('success-border'),
        '4px',
        tokenColor('success'),
        tokenColor('success'),
        true,
        'rgb(20, 108, 53)',
        'rgb(20, 108, 53)',
      ],
      [
        tokenColor('warning-soft'),
        tokenColor('warning-border'),
        '4px',
        'rgb(180, 83, 9)',
        'rgb(180, 83, 9)',
        true,
        'rgb(120, 53, 15)',
        'rgb(120, 53, 15)',
      ],
      [
        tokenColor('danger-soft'),
        tokenColor('danger-border'),
        '4px',
        tokenColor('danger'),
        tokenColor('danger'),
        true,
        'rgb(153, 27, 27)',
        'rgb(153, 27, 27)',
      ],
    ]);
  });
});
