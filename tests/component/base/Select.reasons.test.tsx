import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Select } from '../../../src/components/base';

describe('Select reasons', () => {
  it('a chosen option with a hint is bold: the tooltip around it writes its own data-state, so bold goes by the value', async () => {
    const screen = await render(
      <Select
        aria-label="Currency"
        value="EUR"
        onChange={vi.fn()}
        options={[
          { value: 'EUR', label: 'EUR', hint: 'The main currency.' },
          { value: 'USD', label: 'USD', hint: 'Another currency.' },
        ]}
      />,
    );

    await screen.getByRole('combobox', { name: 'Currency' }).click();
    const weight = (name: string) => getComputedStyle(screen.getByRole('option', { name }).element()).fontWeight;
    expect(weight('EUR')).toBe('700');
    expect(weight('USD')).toBe('400');
  });
});
