import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { CurrencyFilter } from '../../../src/pages/shared/CurrencyFilter';

function ControlledCurrencyFilter({
  currencies,
  onChange = vi.fn(),
}: {
  currencies: string[];
  onChange?: (value: string[]) => void;
}) {
  const [value, setValue] = useState<string[]>([]);
  return (
    <CurrencyFilter
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      currencies={currencies}
    />
  );
}

describe('CurrencyFilter', () => {
  it('up to 4 currencies are a toggle group, and pressing one chooses it', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <ControlledCurrencyFilter currencies={['EUR', 'USD', 'CZK', 'GBP']} onChange={onChange} />,
    );

    await expect.element(screen.getByRole('button', { name: 'GBP' })).toBeVisible();
    await expect.element(screen.getByText('Any currency')).not.toBeInTheDocument();

    await screen.getByRole('button', { name: 'USD' }).click();

    expect(onChange).toHaveBeenCalledWith(['USD']);
    await expect.element(screen.getByRole('button', { name: 'USD' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('5 currencies are a dropdown "Any currency" without Select all, and ticking one chooses it', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <ControlledCurrencyFilter currencies={['EUR', 'USD', 'CZK', 'GBP', 'PLN']} onChange={onChange} />,
    );

    const trigger = screen.getByRole('button', { name: 'Any currency' });
    await expect.element(trigger).toBeVisible();
    await trigger.click();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'PLN' })).toBeVisible();
    await expect.element(screen.getByRole('menuitemcheckbox', { name: 'Select all' })).not.toBeInTheDocument();

    await screen.getByRole('menuitemcheckbox', { name: 'GBP' }).click();

    expect(onChange).toHaveBeenCalledWith(['GBP']);
    await userEvent.keyboard('{Escape}');
    await expect.element(screen.getByRole('button', { name: 'GBP' })).toBeVisible();
  });
});
