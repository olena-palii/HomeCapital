import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ForSection } from '../../../src/components/data';
import type { ForSectionProps } from '../../../src/components/data';

const record = {
  id: 7,
  caption: 'Transfer',
  label: 'Monobank Black -> Wise USD',
  parts: [
    { date: '2026-03-30', amount: 1000, currency: 'EUR' },
    { date: '2026-04-02', amount: 1080, currency: 'USD' },
  ],
};

function section(props: Partial<ForSectionProps> = {}) {
  return <ForSection record={record} onLink={vi.fn()} onRemove={vi.fn()} {...props} />;
}

describe('ForSection', () => {
  it('shows the linked record as a card with its table, its name, and its parts, and a button that asks to unlink it', async () => {
    const onRemove = vi.fn();
    const screen = await render(section({ onRemove }));

    const region = screen.getByRole('region', { name: 'For' });
    await expect
      .element(region.getByRole('listitem'))
      .toHaveTextContent('TransferMonobank Black -> Wise USD1,000.00 EUR2026-03-301,080.00 USD2026-04-02');
    expect(region.getByRole('button', { name: 'Link', exact: true }).elements()).toHaveLength(0);
    await region.getByRole('button', { name: 'Unlink transaction' }).click();

    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('without a record says No linked transaction and has Link, which asks for the chooser', async () => {
    const onLink = vi.fn();
    const screen = await render(section({ record: null, onLink }));

    const region = screen.getByRole('region', { name: 'For' });
    await expect.element(region.getByText('No linked transaction')).toBeVisible();
    expect(region.getByRole('listitem').elements()).toHaveLength(0);
    await region.getByRole('button', { name: 'Link', exact: true }).click();

    expect(onLink).toHaveBeenCalledOnce();
  });
});

describe('ForSection of a named link', () => {
  it('is named by its title, and a fixed section has neither Link nor the button that unlinks', async () => {
    const screen = await render(section({ title: 'Refund For', fixed: true }));
    const region = screen.getByRole('region', { name: 'Refund For' });
    await expect.element(region.getByRole('heading')).toHaveTextContent('Refund For');
    await expect.element(region.getByRole('listitem')).toBeVisible();
    expect(region.getByRole('button').elements()).toHaveLength(0);

    await screen.rerender(section({ title: 'Tax For', fixed: true, record: null }));
    const empty = screen.getByRole('region', { name: 'Tax For' });
    await expect.element(empty.getByText('No linked transaction')).toBeVisible();
    expect(empty.getByRole('button').elements()).toHaveLength(0);
  });

  it('the button that unlinks stands in the top right corner, and the date of the record at the right of its amount', async () => {
    const one = { id: 3, label: 'Food', parts: [{ date: '2026-03-10', amount: 200, currency: 'EUR' }] };
    const screen = await render(section({ title: 'Refund For', record: one }));
    const card = screen.getByRole('region', { name: 'Refund For' }).getByRole('listitem');
    const top = (text: string) => card.getByText(text).element().getBoundingClientRect().top;
    const button = card.getByRole('button', { name: 'Unlink transaction' }).element().getBoundingClientRect();

    await expect.element(card).toHaveTextContent('Food200.00 EUR2026-03-10');
    const buttonLevelWithTheNameAboveTheDate = button.top;
    expect(buttonLevelWithTheNameAboveTheDate).toBeLessThan(top('2026-03-10'));
    expect(button.bottom).toBeLessThanOrEqual(top('200.00 EUR') + 1);

    const fixedCardWithTheDateInThePlaceOfTheButton = section({ title: 'Refund For', record: one, fixed: true });
    await screen.rerender(fixedCardWithTheDateInThePlaceOfTheButton);
    await expect.element(card).toHaveTextContent('Food2026-03-10200.00 EUR');

    const tableOfTheRecordAboveItsName = { ...one, caption: 'Income' };
    await screen.rerender(section({ title: 'Tax For', record: tableOfTheRecordAboveItsName }));
    const tall = screen.getByRole('region', { name: 'Tax For' }).getByRole('listitem');
    const cornerLevelWithTheTable = tall
      .getByRole('button', { name: 'Unlink transaction' })
      .element()
      .getBoundingClientRect();
    expect(cornerLevelWithTheTable.top).toBeLessThan(tall.getByText('Food').element().getBoundingClientRect().top);
  });
});
