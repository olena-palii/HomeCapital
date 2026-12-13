import { describe, expect, it } from 'vitest';
import { ruleFields } from '@db';
import { fits, reasonOf } from '@services/rule-conditions';
import type { RuleCondition, RuleTransaction } from '@services/rule-conditions';

/** A transaction of -45 EUR on 2026-03-10 at the account 1 of the institution 1, described `SILPO 123 KYIV`. */
function transaction(values: Partial<RuleTransaction> = {}): RuleTransaction {
  return {
    date: '2026-03-10',
    utc_datetime: null,
    statement_position: null,
    original_amount: -45,
    original_currency: 'EUR',
    account_id: 1,
    institution_id: 1,
    bank_description: 'SILPO 123 KYIV',
    bank_transaction_id: null,
    bank_variable_symbol: null,
    bank_constant_symbol: null,
    bank_specific_symbol: null,
    bank_reference: null,
    bank_status: null,
    bank_direction: null,
    bank_transaction_type: null,
    bank_counterparty: null,
    bank_counterparty_account: null,
    bank_original_amount: null,
    bank_original_currency: null,
    bank_exchange_rate: null,
    bank_balance_after: null,
    bank_category: null,
    bank_commission_amount: null,
    bank_commission_currency: null,
    bank_commission_type: null,
    bank_commission_description: null,
    bank_counterparty_amount: null,
    bank_counterparty_currency: null,
    bank_external_commission: null,
    bank_asset: null,
    bank_quantity: null,
    bank_price: null,
    ...values,
  };
}

const condition = (
  field: RuleCondition['field'],
  operator: RuleCondition['operator'],
  ...values: RuleCondition['values']
): RuleCondition => ({ field, operator, values });

describe('rule conditions', () => {
  it('a text condition fits by is, is not, contains, does not contain, starts with, and ends with', () => {
    const t = transaction({ bank_counterparty: 'Silpo-Food LLC' });

    expect(fits(condition('counterparty', 'is', 'Silpo-Food LLC'), t)).toBe(true);
    expect(fits(condition('counterparty', 'is', 'Silpo'), t)).toBe(false);
    expect(fits(condition('counterparty', 'is not', 'Silpo'), t)).toBe(true);
    expect(fits(condition('counterparty', 'is not', 'Silpo-Food LLC'), t)).toBe(false);
    expect(fits(condition('description', 'contains', '123'), t)).toBe(true);
    expect(fits(condition('description', 'contains', 'ATB'), t)).toBe(false);
    expect(fits(condition('description', 'does not contain', 'ATB'), t)).toBe(true);
    expect(fits(condition('description', 'does not contain', '123'), t)).toBe(false);
    expect(fits(condition('description', 'starts with', 'SILPO'), t)).toBe(true);
    expect(fits(condition('description', 'starts with', 'KYIV'), t)).toBe(false);
    expect(fits(condition('description', 'ends with', 'KYIV'), t)).toBe(true);
    expect(fits(condition('description', 'ends with', 'SILPO'), t)).toBe(false);
  });

  it('text is compared ignoring case in Latin and Cyrillic, and the spaces around it', () => {
    expect(fits(condition('description', 'contains', 'silpo'), transaction())).toBe(true);
    expect(fits(condition('description', 'contains', 'сільпо'), transaction({ bank_description: 'СІЛЬПО Київ' }))).toBe(
      true,
    );
    expect(fits(condition('description', 'is', '  silpo  '), transaction({ bank_description: ' SILPO ' }))).toBe(true);
  });

  it('is one of fits any of its values, and is not one of none of them', () => {
    const t = transaction({ bank_transaction_type: 'WHT' });

    expect(fits(condition('transaction_type', 'is one of', 'Tax', 'wht'), t)).toBe(true);
    expect(fits(condition('transaction_type', 'is one of', 'Tax', 'Deposit'), t)).toBe(false);
    expect(fits(condition('transaction_type', 'is not one of', 'Tax', 'Deposit'), t)).toBe(true);
    expect(fits(condition('transaction_type', 'is not one of', 'Tax', 'WHT'), t)).toBe(false);
  });

  it('a number condition fits by equals, does not equal, greater than, less than, and between, at two decimals', () => {
    const t = transaction({ bank_balance_after: 100.004 });

    expect(fits(condition('balance_after', 'equals', 100), t)).toBe(true);
    expect(fits(condition('balance_after', 'equals', 100.01), t)).toBe(false);
    expect(fits(condition('balance_after', 'does not equal', 100.01), t)).toBe(true);
    expect(fits(condition('balance_after', 'does not equal', 100.001), t)).toBe(false);
    expect(fits(condition('balance_after', 'greater than', 99.99), t)).toBe(true);
    expect(fits(condition('balance_after', 'greater than', 100.002), t)).toBe(false);
    expect(fits(condition('balance_after', 'less than', 100.01), t)).toBe(true);
    expect(fits(condition('balance_after', 'less than', 100), t)).toBe(false);
    expect(fits(condition('balance_after', 'between', 100, 200), t)).toBe(true);
    expect(fits(condition('balance_after', 'between', 50, 100), t)).toBe(true);
    expect(fits(condition('balance_after', 'between', 100.01, 200), t)).toBe(false);
  });

  it('the amount is compared with its sign: less than 0 is money out', () => {
    expect(fits(condition('amount', 'less than', 0), transaction({ original_amount: -45 }))).toBe(true);
    expect(fits(condition('amount', 'less than', 0), transaction({ original_amount: 12 }))).toBe(false);
    expect(fits(condition('amount', 'between', -50, -40), transaction({ original_amount: -45 }))).toBe(true);
    expect(fits(condition('amount', 'equals', 45), transaction({ original_amount: -45 }))).toBe(false);
  });

  it('a choice condition fits the institution, the account, and a currency of the transaction', () => {
    const t = transaction({
      institution_id: 2,
      account_id: 5,
      original_currency: 'EUR',
      bank_original_currency: 'USD',
    });

    expect(fits(condition('institution', 'is one of', 1, 2), t)).toBe(true);
    expect(fits(condition('institution', 'is not one of', 2), t)).toBe(false);
    expect(fits(condition('account', 'is one of', 5), t)).toBe(true);
    expect(fits(condition('account', 'is one of', 4), t)).toBe(false);
    expect(fits(condition('currency', 'is one of', 'EUR'), t)).toBe(true);
    expect(fits(condition('currency', 'is not one of', 'USD'), t)).toBe(true);
    expect(fits(condition('bank_original_currency', 'is one of', 'USD'), t)).toBe(true);
  });

  it('a date condition fits by before, after, and between, both ends included', () => {
    const t = transaction({ date: '2026-03-10' });

    expect(fits(condition('date', 'before', '2026-03-11'), t)).toBe(true);
    expect(fits(condition('date', 'before', '2026-03-10'), t)).toBe(false);
    expect(fits(condition('date', 'after', '2026-03-09'), t)).toBe(true);
    expect(fits(condition('date', 'after', '2026-03-10'), t)).toBe(false);
    expect(fits(condition('date', 'between', '2026-03-10', '2026-03-10'), t)).toBe(true);
    expect(fits(condition('date', 'between', '2026-03-11', '2026-03-31'), t)).toBe(false);
    expect(ruleFields).not.toContain('bank_date');
  });

  it('a transaction without the value fits is empty, is not, does not contain, is not one of, and does not equal, and no other operator', () => {
    const t = transaction({ bank_counterparty: null, bank_quantity: null });
    const without = (operator: RuleCondition['operator'], ...values: RuleCondition['values']) =>
      fits(condition('counterparty', operator, ...values), t);

    expect(without('is empty')).toBe(true);
    expect(without('is not', 'Silpo')).toBe(true);
    expect(without('does not contain', 'Silpo')).toBe(true);
    expect(without('is not one of', 'Silpo')).toBe(true);
    expect(fits(condition('quantity', 'does not equal', 1), t)).toBe(true);
    expect(without('is', 'Silpo')).toBe(false);
    expect(without('contains', 'Silpo')).toBe(false);
    expect(without('starts with', 'Silpo')).toBe(false);
    expect(without('ends with', 'Silpo')).toBe(false);
    expect(without('is one of', 'Silpo')).toBe(false);
    expect(without('is not empty')).toBe(false);
    expect(fits(condition('quantity', 'equals', 1), t)).toBe(false);
    expect(fits(condition('quantity', 'greater than', 0), t)).toBe(false);
    expect(fits(condition('quantity', 'less than', 0), t)).toBe(false);
    expect(fits(condition('quantity', 'between', 0, 1), t)).toBe(false);
    expect(fits(condition('quantity', 'is empty'), t)).toBe(true);
    expect(fits(condition('quantity', 'is not empty'), t)).toBe(false);
    expect(fits(condition('counterparty', 'is not empty'), transaction({ bank_counterparty: 'Silpo' }))).toBe(true);
    expect(fits(condition('counterparty', 'is empty'), transaction({ bank_counterparty: 'Silpo' }))).toBe(false);
  });

  it('a condition is written as text for a reason: description contains "SILPO", institution is one of "Monobank"', () => {
    const names = { institution: (id: number) => (id === 1 ? 'Monobank' : undefined), account: () => undefined };

    expect(reasonOf(condition('description', 'contains', 'SILPO'), names)).toBe('Description contains "SILPO"');
    expect(reasonOf(condition('institution', 'is one of', 1), names)).toBe('Institution is one of "Monobank"');
    expect(reasonOf(condition('institution', 'is one of', 1, 9), names)).toBe(
      'Institution is one of "Monobank", Deleted',
    );
    expect(reasonOf(condition('amount', 'between', -50, -40), names)).toBe('Amount between -50 and -40');
    expect(reasonOf(condition('amount', 'equals', 0), names)).toBe('Amount equals 0');
    expect(reasonOf(condition('counterparty', 'is empty'), names)).toBe('Counterparty is empty');
    expect(reasonOf(condition('date', 'after', '2026-03-01'), names)).toBe('Date after 2026-03-01');
  });

  it('contains one of, starts with one of, and ends with one of fit a value that any of their values fits, and their negative ones a value that none fits', () => {
    const t = transaction({ bank_description: '  Lidl Praha 5  ' });
    const fit = (operator: RuleCondition['operator'], ...values: string[]) =>
      fits(condition('description', operator, ...values), t);

    expect(fit('contains one of', 'albert', 'PRAHA')).toBe(true);
    expect(fit('contains one of', 'albert', 'tesco')).toBe(false);
    expect(fit('does not contain any of', 'albert', 'tesco')).toBe(true);
    expect(fit('does not contain any of', 'albert', 'praha')).toBe(false);
    expect(fit('starts with one of', 'albert', ' LIDL ')).toBe(true);
    expect(fit('starts with one of', 'albert', 'praha')).toBe(false);
    expect(fit('does not start with any of', 'albert', 'praha')).toBe(true);
    expect(fit('does not start with any of', 'albert', 'lidl')).toBe(false);
    expect(fit('ends with one of', 'albert', 'praha 5')).toBe(true);
    expect(fit('ends with one of', 'albert', 'lidl')).toBe(false);
    expect(fit('does not end with any of', 'albert', 'lidl')).toBe(true);
    expect(fit('does not end with any of', 'albert', ' 5')).toBe(false);
  });

  it('does not start with and does not end with fit a value that does not start or end so', () => {
    const t = transaction({ bank_description: 'СІЛЬПО 123 KYIV' });

    expect(fits(condition('description', 'does not start with', 'atb'), t)).toBe(true);
    expect(fits(condition('description', 'does not start with', 'сільпо'), t)).toBe(false);
    expect(fits(condition('description', 'does not end with', 'lviv'), t)).toBe(true);
    expect(fits(condition('description', 'does not end with', 'kyiv'), t)).toBe(false);
  });

  it('a transaction without the value fits every negative text operator, and not is not empty', () => {
    const t = transaction({ bank_counterparty: '  ' });
    const fit = (operator: RuleCondition['operator']) => fits(condition('counterparty', operator, 'x'), t);

    expect(
      (
        [
          'is not',
          'is not one of',
          'does not contain',
          'does not contain any of',
          'does not start with',
          'does not start with any of',
          'does not end with',
          'does not end with any of',
        ] as const
      ).filter(fit),
    ).toHaveLength(8);
    expect(fits(condition('counterparty', 'is empty'), t)).toBe(true);
    expect(fits(condition('counterparty', 'is not empty'), t)).toBe(false);
    expect(
      (['contains one of', 'starts with', 'starts with one of', 'ends with', 'ends with one of'] as const).some(fit),
    ).toBe(false);
  });

  it('a reason lists the values of an operator of a list: Description contains one of "LIDL", "ALBERT"', () => {
    const names = { institution: () => undefined, account: () => undefined };

    expect(reasonOf(condition('description', 'contains one of', 'LIDL', 'ALBERT'), names)).toBe(
      'Description contains one of "LIDL", "ALBERT"',
    );
    expect(reasonOf(condition('counterparty', 'does not end with any of', 's.r.o.'), names)).toBe(
      'Counterparty does not end with any of "s.r.o."',
    );
  });

  it('a number operator reads a text as a number when the whole text is one: 3050 fits between 3000 and 3299, and 5411 with spaces around it equals 5411', () => {
    const category = (value: string | null) => transaction({ bank_category: value });

    expect(fits(condition('bank_category', 'between', 3000, 3299), category('3050'))).toBe(true);
    expect(fits(condition('bank_category', 'between', 3000, 3299), category('3300'))).toBe(false);
    for (const value of ['5411', ' 5411 ']) {
      expect(fits(condition('bank_category', 'equals', 5411), category(value))).toBe(true);
      expect(fits(condition('bank_category', 'greater than', 5000), category(value))).toBe(true);
      expect(fits(condition('bank_category', 'does not equal', 5411), category(value))).toBe(false);
    }
    expect(fits(condition('bank_category', 'less than', 0), category('-12.5'))).toBe(true);
  });

  it('a text that is not a number fits no number operator but does not equal, and an empty value only does not equal', () => {
    const numberOperators = [
      condition('bank_category', 'between', 3000, 9999),
      condition('bank_category', 'greater than', 5000),
      condition('bank_category', 'less than', 9999),
      condition('bank_category', 'equals', 5411),
    ];
    for (const value of ['Groceries', '5411 Groceries', null, '  ']) {
      const t = transaction({ bank_category: value });
      expect(numberOperators.some((each) => fits(each, t))).toBe(false);
      expect(fits(condition('bank_category', 'does not equal', 5411), t)).toBe(true);
    }
  });

  it('is not between, is less or equal, and is greater or equal fit a number the positive operator does not fit, both ends of between excluded', () => {
    const category = (value: string) => transaction({ bank_category: value });

    expect(fits(condition('bank_category', 'is not between', 3000, 3299), category('3300'))).toBe(true);
    expect(fits(condition('bank_category', 'is not between', 3000, 3299), category('3000'))).toBe(false);
    expect(fits(condition('bank_category', 'is not between', 3000, 3299), category('3299'))).toBe(false);
    expect(fits(condition('bank_category', 'is less or equal', 5411), category('5411'))).toBe(true);
    expect(fits(condition('bank_category', 'is less or equal', 5411), category('5412'))).toBe(false);
    expect(fits(condition('bank_category', 'is greater or equal', 5411), category('5411'))).toBe(true);
    expect(fits(condition('bank_category', 'is greater or equal', 5411), category('5410'))).toBe(false);
    expect(fits(condition('amount', 'is not between', -50, -40), transaction({ original_amount: -39.99 }))).toBe(true);
    expect(fits(condition('amount', 'is not between', -50, -40), transaction({ original_amount: -45 }))).toBe(false);
  });

  it('a text that is not a number and an empty value fit is not between, is less or equal, and is greater or equal', () => {
    const negative = [
      condition('bank_category', 'is not between', 3000, 9999),
      condition('bank_category', 'is less or equal', 5000),
      condition('bank_category', 'is greater or equal', 9999),
    ];
    for (const value of ['Groceries', '5411 Groceries', null, '  ']) {
      const t = transaction({ bank_category: value });
      expect(negative.every((each) => fits(each, t))).toBe(true);
    }
  });

  it('a reason writes is not between with both of its values: Bank Category is not between 4000 and 4999', () => {
    const names = { institution: () => undefined, account: () => undefined };

    expect(reasonOf(condition('bank_category', 'is not between', 4000, 4999), names)).toBe(
      'Bank Category is not between 4000 and 4999',
    );
    expect(reasonOf(condition('amount', 'is greater or equal', 0), names)).toBe('Amount is greater or equal 0');
  });

  it('a text operator on a number compares the number as text without trailing zeros: Amount ends with ".99" fits -12.99', () => {
    const amount = (value: number) => transaction({ original_amount: value });

    expect(fits(condition('amount', 'ends with', '.99'), amount(-12.99))).toBe(true);
    expect(fits(condition('amount', 'ends with', '.99'), amount(-12.9))).toBe(false);
    expect(fits(condition('amount', 'is', '-1250.5'), amount(-1250.5))).toBe(true);
    expect(fits(condition('amount', 'is', '100.00'), amount(100))).toBe(false);
    expect(fits(condition('amount', 'starts with one of', '-12', '5'), amount(-1250.5))).toBe(true);
    expect(fits(condition('amount', 'contains', ','), amount(-1250.5))).toBe(false);
  });

  it('a reason writes the values of a number operator as numbers and of a text operator as text, on any field', () => {
    const names = { institution: () => undefined, account: () => undefined };

    expect(reasonOf(condition('bank_category', 'between', 3000, 3299), names)).toBe(
      'Bank Category between 3000 and 3299',
    );
    expect(reasonOf(condition('amount', 'ends with', '.99'), names)).toBe('Amount ends with ".99"');
  });
});
