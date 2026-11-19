import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { EmptyState } from '../../../src/components/base';

describe('EmptyState', () => {
  it('an empty state shows its text', async () => {
    const screen = await render(<EmptyState text="No data found" />);

    await expect.element(screen.getByText('No data found')).toBeVisible();
  });
});
