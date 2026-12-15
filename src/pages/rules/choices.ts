import { currencyChoices } from '../shared/currency-choices';
import type { RuleChoices } from './rule-form';

/** What loads each list of `RuleChoices`. */
export const ruleChoiceLoaders = {
  fields: () => window.api.rules.conditionFields(),
  institutions: () => window.api.institutions.choices(),
  accounts: () => window.api.accounts.choices(),
  currencies: () => currencyChoices(),
  categories: () => window.api.categories.choices(),
  incomeCategories: () => window.api.incomeCategories.choices(),
} satisfies { [K in keyof RuleChoices]: () => Promise<RuleChoices[K]> };
