import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { Spinner } from '../../../src/components/base';

describe('Spinner', () => {
  it('a spinner is a status named "Loading"', async () => {
    const screen = await render(<Spinner />);

    await expect.element(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
  });
});
