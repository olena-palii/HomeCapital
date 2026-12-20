import { describe, it, expect } from 'vitest';
import { PositiveNumberField, TickerField, textMatchKey } from '@services/core/fields';

describe('fields reasons', () => {
  it('numbers match to the decimals of the field, or 2 when not set, so 10.5, 10.50 and 10.501 match', () => {
    const field = new PositiveNumberField('amount');
    expect(new Set([10.5, 10.5, 10.501].map((v) => field.matchKey(v)))).toEqual(new Set(['10.50']));
    expect(new PositiveNumberField('amount', 3).matchKey(10.501)).not.toBe(
      new PositiveNumberField('amount', 3).matchKey(10.5),
    );
  });

  it('an empty form field is sent as null, so a number field reports it as required, not as a wrong format', () => {
    const parsed = new PositiveNumberField('amount').schema.safeParse(null);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0].message).toBe('Amount is required');
  });

  it('a ticker is 1-6 letters or digits, optionally . or - and 1-4 more, such as AAPL, BRK.B, VOW3.DE and RDS-A', () => {
    const schema = new TickerField('ticker').schema;
    for (const ticker of ['AAPL', 'BRK.B', 'VOW3.DE', 'RDS-A']) expect(schema.safeParse(ticker).success).toBe(true);
    for (const ticker of ['TOOLONGX', 'BRK.TOOLONG', 'A_B']) expect(schema.safeParse(ticker).success).toBe(false);
  });

  it('text in another language is compared trimmed and lower-cased, and pluralizing it never throws', () => {
    expect(textMatchKey(' ПОДАРУНОК ')).toBe(textMatchKey('подарунок'));
    expect(textMatchKey(' Gift')).toBe(textMatchKey('GIFTS'));
  });
});
