import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { MultiSelect } from '../../../src/components/base';

describe('MultiSelect reasons', () => {
  it('the clear X stands over the trigger, not inside it: a button cannot hold another button', async () => {
    const screen = await render(
      <MultiSelect
        value={['date']}
        onChange={vi.fn()}
        options={[
          { value: 'date', label: 'Date' },
          { value: 'amount', label: 'Amount' },
        ]}
        placeholder="Columns"
        clear={{ label: 'Reset columns', onClear: vi.fn() }}
      />,
    );

    const clear = screen.getByRole('button', { name: 'Reset columns' }).element();
    expect(clear.parentElement?.closest('button')).toBeNull();
  });
});
