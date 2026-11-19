import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Checkbox, FormRow, FormStack, TextInput } from '../../../src/components/base';

describe('FormStack and FormRow', () => {
  it('fields in a stack are 16px apart, and two fields in a row share it in halves, 16px apart', async () => {
    const screen = await render(
      <div className="w-[400px]">
        <FormStack>
          <TextInput label="Name" value="" onChange={vi.fn()} />
          <FormRow>
            <TextInput label="Amount" value="" onChange={vi.fn()} />
            <TextInput label="Currency" value="" onChange={vi.fn()} />
          </FormRow>
          <FormRow>
            <Checkbox label="Mandatory" checked={false} onChange={vi.fn()} />
            <Checkbox label="Regular" checked={false} onChange={vi.fn()} />
          </FormRow>
        </FormStack>
      </div>,
    );
    const box = (name: string) => screen.getByRole('textbox', { name }).element().getBoundingClientRect();
    const label = (text: string) => screen.getByText(text).element().getBoundingClientRect();

    expect(label('Amount').top - box('Name').bottom).toBe(16);
    expect([box('Amount').width, box('Currency').width]).toEqual([192, 192]);
    expect(box('Currency').left - box('Amount').right).toBe(16);
    expect(label('Mandatory').top - box('Amount').bottom).toBe(16);
    expect(label('Regular').left).toBeGreaterThanOrEqual(box('Currency').left);
  });
});
