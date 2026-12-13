import type { RuleInput, RuleResultInput } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newBalanceServices } from '../balances/helpers';
import type { BalanceServices } from '../balances/helpers';

export { unwrap, addAccount, addBank };
export type Services = BalanceServices;

/** A rule, with the values of its one result beside its own: they replace those of its first result. */
export type RuleValues = Partial<RuleInput> & Partial<RuleResultInput>;

const RESULT_KEYS = [
  'action',
  'table',
  'category_id',
  'income_category_id',
  'tax_type',
  'tax_base',
  'commission_type',
  'transfer_type',
] as const;

/**
 * A rule of `base` with `values` over it: the values of a result go to its first result.
 * @param base - the rule with one result.
 */
export function ruleOf(base: RuleInput, values: RuleValues = {}): RuleInput {
  const own = { ...values } as Record<string, unknown>;
  const result = { ...base.results[0] } as Record<string, unknown>;
  for (const key of RESULT_KEYS)
    if (key in own) {
      result[key] = own[key];
      delete own[key];
    }
  return { ...base, results: [result as RuleResultInput], ...(own as Partial<RuleInput>) };
}

/**
 * Services with the banks Monobank and Privat, the EUR account Black of Monobank, the categories Groceries and
 * Household, and the income category Salary.
 */
export function rulesSetup() {
  const services = newBalanceServices();
  const mono = addBank(services, 'Monobank');
  const privat = addBank(services, 'Privat');
  const black = addAccount(services, {
    institution_id: mono.id,
    name: 'Black',
    currency: 'EUR',
    account_number: '26201234',
  });
  const groceries = unwrap(services.categories.create({ name: 'Groceries' }));
  const household = unwrap(services.categories.create({ name: 'Household' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  /** A rule: by default `Silpo groceries`, description contains `silpo`, Expense of Groceries. */
  const input = (values: RuleValues = {}): RuleInput =>
    ruleOf(
      {
        name: 'Silpo groceries',
        conditions: [{ field: 'description', operator: 'contains', values: ['silpo'] }],
        results: [{ action: 'create', table: 'expenses', category_id: groceries.id }],
      },
      values,
    );
  /** Stores a rule of `input`. */
  const addRule = (values: RuleValues = {}) => unwrap(services.rules.create(input(values)));
  return { services, mono, privat, black, groceries, household, salary, input, addRule };
}
