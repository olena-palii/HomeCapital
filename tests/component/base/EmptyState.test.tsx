import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { CircleAlert } from 'lucide-react';
import { EmptyState } from '../../../src/components/base';

/** Whether the empty state with this text shows the Lucide icon of this class, the icon color, and the text color. */
const look = (screen: Awaited<ReturnType<typeof render>>, text: string, iconClass: string) => {
  const paragraph = screen.getByText(text).element();
  const icon = paragraph.parentElement!.querySelector('svg')!;
  return {
    icon: icon.classList.contains(iconClass),
    iconColor: getComputedStyle(icon).color,
    textColor: getComputedStyle(paragraph).color,
  };
};

describe('EmptyState', () => {
  it('an empty state shows its text', async () => {
    const screen = await render(<EmptyState text="No data found" />);

    await expect.element(screen.getByText('No data found')).toBeVisible();
  });

  it('shows a text-faint Inbox and text-muted text by default; with tone danger, the given icon and the text in danger', async () => {
    const screen = await render(
      <>
        <EmptyState text="No data found" />
        <EmptyState icon={CircleAlert} tone="danger" text="Could not load the records" />
      </>,
    );

    expect(look(screen, 'No data found', 'lucide-inbox')).toEqual({
      icon: true,
      iconColor: 'rgb(156, 163, 175)',
      textColor: 'rgb(107, 114, 128)',
    });
    expect(look(screen, 'Could not load the records', 'lucide-circle-alert')).toEqual({
      icon: true,
      iconColor: 'rgb(220, 38, 38)',
      textColor: 'rgb(220, 38, 38)',
    });
  });
});
