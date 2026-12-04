import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Dialog, SearchField } from '../../../src/components/base';
import type { SearchFieldProps } from '../../../src/components/base';
import { shownTooltip } from '../tooltip';

/** A SearchField with an empty value and a spy unless the test sets them. */
function search(props: Partial<SearchFieldProps> = {}) {
  return <SearchField value="" onChange={vi.fn()} {...props} />;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('SearchField', () => {
  it('shows typed text at once and calls onChange once with the whole text 300 ms after the last keystroke', async () => {
    const onChange = vi.fn();
    const screen = await render(search({ onChange }));
    const field = screen.getByRole('textbox', { name: 'Search' });

    await userEvent.type(field, 'food');
    await expect.element(field).toHaveValue('food');
    await pause(200);
    const early = onChange.mock.calls.length;

    await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
    await pause(350);
    expect(early).toBe(0);
    expect(onChange.mock.calls).toEqual([['food']]);
  });

  it('a new value from outside replaces the text in the field', async () => {
    const screen = await render(search({ value: 'food' }));
    await screen.rerender(search({ value: '' }));

    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('');
  });

  it('a new value from outside drops the text typed but not sent yet', async () => {
    const onChange = vi.fn();
    const screen = await render(search({ value: 'food', onChange }));
    const field = screen.getByRole('textbox', { name: 'Search' });

    await userEvent.type(field, 's');
    await screen.rerender(search({ value: '', onChange }));
    await pause(400);

    await expect.element(field).toHaveValue('');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('with text, Clear search (with a tooltip) empties the field at once, drops the pending call, and keeps focus', async () => {
    const onChange = vi.fn();
    const screen = await render(search({ onChange }));
    const field = screen.getByRole('textbox', { name: 'Search' });
    const clear = screen.getByRole('button', { name: 'Clear search' });
    const before = clear.query();
    await screen.rerender(search({ onChange, value: 'food' }));
    await clear.hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Clear search');

    await userEvent.type(field, ' shop');
    await clear.click();
    const atOnce = [...onChange.mock.calls];
    await pause(400);

    expect(before).toBeNull();
    await expect.element(field).toHaveValue('');
    await expect.element(field).toHaveFocus();
    expect(atOnce).toEqual([['']]);
    expect(onChange.mock.calls).toEqual([['']]);
  });

  it('Esc empties the field and calls onChange with an empty search at once', async () => {
    const onChange = vi.fn();
    const screen = await render(search({ onChange }));
    const field = screen.getByRole('textbox', { name: 'Search' });

    await userEvent.type(field, 'food');
    await userEvent.keyboard('{Escape}');
    const atOnce = [...onChange.mock.calls];
    await pause(400);

    await expect.element(field).toHaveValue('');
    expect(atOnce).toEqual([['']]);
    expect(onChange.mock.calls).toEqual([['']]);
  });

  it('inside a dialog, Esc with text clears the search and keeps the dialog open; a second Esc closes it', async () => {
    const onClose = vi.fn();
    const screen = await render(
      <Dialog title="Pick" onClose={onClose}>
        {search()}
      </Dialog>,
    );
    const field = screen.getByRole('textbox', { name: 'Search' });

    await userEvent.type(field, 'food');
    await userEvent.keyboard('{Escape}');
    await expect.element(field).toHaveValue('');
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('is 34px high and 320px wide with a Search icon in it', async () => {
    const screen = await render(search());
    const box = screen.getByRole('textbox', { name: 'Search' }).element().getBoundingClientRect();
    const icon = screen.container.querySelector('svg.lucide-search')!.getBoundingClientRect();

    expect([box.height, box.width]).toEqual([34, 320]);
    expect(icon.left).toBeGreaterThan(box.left);
    expect(icon.right).toBeLessThan(box.left + 40);
  });
});
