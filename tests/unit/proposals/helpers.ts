import { linksSetup, unwrap } from '../transaction-links/helpers';
import { ruleOf } from '../rules/helpers';
import type { RuleValues } from '../rules/helpers';

export { unwrap };

/**
 * The services of `linksSetup`: Monobank with Black and its statement (`-45 Groceries`, `+800 Salary`, `+12 Money
 * back`, `-105 Purchase`, `-300 To savings`, `0 Card check`), IBKR with Gold and `+30 Dividend` in USD, the category
 * Food, and the income category Salary; with `addRule` to store a rule and `proposalOf` to read the proposal of a
 * transaction by its description.
 */
export function proposalsSetup() {
  const base = linksSetup();
  const { services, food, tx } = base;
  /** Stores a rule: by default `Groceries`, description contains `groceries`, Expense of Food, Suggestion. */
  const addRule = (values: RuleValues = {}) =>
    unwrap(
      services.rules.create(
        ruleOf(
          {
            name: 'Groceries',
            conditions: [{ field: 'description', operator: 'contains', values: ['groceries'] }],
            results: [{ action: 'create', table: 'expenses', category_id: food.id }],
          },
          values,
        ),
      ),
    );
  /** The proposal of the transaction of this description. */
  const proposalOf = (description: string) => unwrap(services.proposals.of(tx(description)));
  return { ...base, addRule, proposalOf };
}
