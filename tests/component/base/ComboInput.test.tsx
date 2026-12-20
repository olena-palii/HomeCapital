import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { ComboInput } from '../../../src/components/base';

const names = ['Bank A', 'Bank B', 'Cash Wallet'];

function StatefulComboInputInForm({
  initial = '',
  onChange = vi.fn(),
  onSubmit = vi.fn(),
}: {
  initial?: string;
  onChange?: (value: string) => void;
  onSubmit?: () => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <ComboInput
        label="Name"
        required
        placeholder="Enter balance name..."
        value={value}
        onChange={(v) => {
          setValue(v);
          onChange(v);
        }}
        suggestions={names}
      />
    </form>
  );
}

describe('ComboInput', () => {
  it('is a text field with its label and placeholder, whose click opens the list of every suggestion', async () => {
    const screen = await render(<StatefulComboInputInForm />);
    const input = screen.getByRole('combobox', { name: 'Name *' });
    await expect.element(input).toHaveAttribute('placeholder', 'Enter balance name...');
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
    await input.click();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(names);
  });

  it('the focus alone opens no list, so a dialog that focuses a filled field shows none; the down arrow opens it', async () => {
    const screen = await render(
      <div>
        <button type="button">Before</button>
        <StatefulComboInputInForm initial="Bank A" />
      </div>,
    );
    await screen.getByRole('button', { name: 'Before' }).click();
    await userEvent.keyboard('{Tab}');
    await expect.element(screen.getByRole('combobox', { name: 'Name *' })).toHaveFocus();
    expect(screen.getByRole('listbox').elements()).toEqual([]);

    await userEvent.keyboard('{ArrowDown}');

    await expect.element(screen.getByRole('listbox')).toBeVisible();
  });

  it('after a pick, clicking the field again opens the list again', async () => {
    const screen = await render(<StatefulComboInputInForm />);
    const input = screen.getByRole('combobox', { name: 'Name *' });
    await input.click();
    await screen.getByRole('option', { name: 'Cash Wallet' }).click();
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
    await input.click();
    await expect.element(screen.getByRole('listbox')).toBeVisible();
  });

  it('typing lists the suggestions that contain the text, ignoring case', async () => {
    const screen = await render(<StatefulComboInputInForm />);
    await screen.getByRole('combobox', { name: 'Name *' }).fill('bank');
    const options = screen.getByRole('option');
    expect(options.elements().map((option) => option.textContent)).toEqual(['Bank A', 'Bank B']);
  });

  it('clicking a suggestion sets the value and closes the list', async () => {
    const onChange = vi.fn();
    const screen = await render(<StatefulComboInputInForm onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Name *' });
    await input.fill('ba');
    await screen.getByRole('option', { name: 'Bank B' }).click();

    await expect.element(input).toHaveValue('Bank B');
    expect(onChange).toHaveBeenLastCalledWith('Bank B');
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
  });

  it('a new value is kept as typed, and with no match there is no list', async () => {
    const screen = await render(<StatefulComboInputInForm />);
    const input = screen.getByRole('combobox', { name: 'Name *' });
    await input.fill('Broker X');
    await expect.element(input).toHaveValue('Broker X');
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
  });

  it('arrows highlight a suggestion and Enter picks it without submitting the form', async () => {
    const onSubmit = vi.fn();
    const screen = await render(<StatefulComboInputInForm onSubmit={onSubmit} />);
    const input = screen.getByRole('combobox', { name: 'Name *' });
    await input.fill('bank');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expect.element(screen.getByRole('option', { name: 'Bank B' })).toHaveAttribute('data-highlighted');
    await userEvent.keyboard('{ArrowUp}{Enter}');

    await expect.element(input).toHaveValue('Bank A');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('Enter with no highlighted suggestion submits the form as in any text field', async () => {
    const onSubmit = vi.fn();
    const screen = await render(<StatefulComboInputInForm onSubmit={onSubmit} />);
    await screen.getByRole('combobox', { name: 'Name *' }).fill('bank');
    await userEvent.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('Esc closes the list and keeps the text', async () => {
    const screen = await render(<StatefulComboInputInForm />);
    const input = screen.getByRole('combobox', { name: 'Name *' });
    await input.fill('bank');
    await expect.element(screen.getByRole('listbox')).toBeVisible();
    await userEvent.keyboard('{Escape}');

    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
    await expect.element(input).toHaveValue('bank');
    await expect.element(input).toHaveFocus();
  });

  it('a suggestion with a description shows it after the value, is found by either, and a pick sets the value', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <ComboInput
        label="Asset"
        value=""
        onChange={onChange}
        suggestions={[{ value: 'BTC', description: 'Bitcoin' }, { value: 'USDT', description: 'Tether' }, 'SOL']}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'Asset' });
    await input.click();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['BTCBitcoin', 'USDTTether', 'SOL']);
    await input.fill('teth');
    await screen.getByRole('option', { name: 'USDT Tether' }).click();
    expect(onChange).toHaveBeenLastCalledWith('USDT');
  });
});
