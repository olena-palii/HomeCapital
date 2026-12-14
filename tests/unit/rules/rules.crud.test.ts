import { describe, expect, it } from 'vitest';
import type { RuleInput } from '@services';
import { reasonOf } from '@services/rule-conditions';
import { HEADER, importInto, row } from '../transactions/helpers';
import { rulesSetup, unwrap } from './helpers';

describe('RuleService', () => {
  it('a rule is stored with its name, its conditions in their order, its result, and its level, and is read back', () => {
    const { services, mono, groceries, addRule } = rulesSetup();

    const { id } = addRule({
      name: 'Silpo at Monobank',
      conditions: [
        { field: 'description', operator: 'contains', values: ['SILPO'] },
        { field: 'institution', operator: 'is one of', values: [mono.id] },
        { field: 'amount', operator: 'between', values: [-100, 0] },
      ],
      level: 'sure',
    });

    expect(services.rules.get(id)).toMatchObject({
      name: 'Silpo at Monobank',
      enabled: true,
      conditions: [
        { field: 'description', operator: 'contains', values: ['SILPO'] },
        { field: 'institution', operator: 'is one of', values: [mono.id] },
        { field: 'amount', operator: 'between', values: [-100, 0] },
      ],
      results: [{ action: 'create', table: 'expenses', category_id: groceries.id, label: 'Expense · Groceries' }],
      level: 'sure',
      result: 'Expense · Groceries',
    });
  });

  it('a rule is stored with its results in their order, of any tables and Ignore together', () => {
    const { services, household, groceries, addRule } = rulesSetup();

    const { id } = addRule({
      name: 'Online store',
      results: [
        { action: 'create', table: 'expenses', category_id: household.id },
        { action: 'ignore' },
        { action: 'create', table: 'taxes', tax_type: 'military' },
        { action: 'create', table: 'expenses', category_id: groceries.id },
      ],
    });

    expect(services.rules.get(id)?.results).toEqual([
      expect.objectContaining({ action: 'create', table: 'expenses', category_id: household.id }),
      expect.objectContaining({ action: 'ignore', table: null, label: 'Ignore' }),
      expect.objectContaining({
        table: 'taxes',
        tax_type: 'military',
        tax_base: 'unknown',
        label: 'Tax · military, unknown',
      }),
      expect.objectContaining({ table: 'expenses', category_id: groceries.id, label: 'Expense · Groceries' }),
    ]);
  });

  it('a rule without a result fails with A rule needs a result, and a result without the value of its table fails naming the result', () => {
    const { services, input, household } = rulesSetup();

    expect(services.rules.create(input({ results: [] }))).toMatchObject({
      ok: false,
      issues: [{ field: 'results', message: 'A rule needs a result' }],
    });
    expect(
      services.rules.create(
        input({
          results: [
            { action: 'create', table: 'expenses', category_id: household.id },
            { action: 'create', table: 'incomes' },
          ],
        }),
      ),
    ).toMatchObject({ ok: false, issues: [{ field: 'results', message: 'Result 2: Income category is required' }] });
    expect(
      services.rules.create(input({ results: [{ action: 'create', table: 'expenses', category_id: 99 }] })),
    ).toMatchObject({
      ok: false,
      issues: [{ field: 'results', message: 'Result 1: Category 99 does not exist' }],
    });
  });

  it('a rule with two equal results fails naming them', () => {
    const { services, input, household } = rulesSetup();

    const result = services.rules.create(
      input({
        results: [
          { action: 'create', table: 'expenses', category_id: household.id },
          { action: 'ignore' },
          { action: 'create', table: 'expenses', category_id: household.id, tax_type: 'tax' },
        ],
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      issues: [{ field: 'results', message: 'Result 3 is equal to Result 1' }],
    });
  });

  it('a rule with several results is listed with the result 3 options and the level Choice, and is stored as a Suggestion', () => {
    const { services, household, addRule } = rulesSetup();
    const { id } = addRule({
      level: 'sure',
      results: [
        { action: 'create', table: 'expenses', category_id: household.id },
        { action: 'create', table: 'dividends' },
        { action: 'ignore' },
      ],
    });

    expect(services.rules.get(id)).toMatchObject({ result: '3 options', level: 'choice' });

    unwrap(services.rules.update(id, { results: [{ action: 'ignore' }] }));
    expect(services.rules.get(id)).toMatchObject({ result: 'Ignore', level: 'suggestion' });
  });

  it('list keeps a rule when any of its results is of the result chosen, and filters by the level Choice', () => {
    const { services, household, salary, addRule } = rulesSetup();
    addRule({ name: 'Silpo groceries', level: 'sure' });
    addRule({
      name: 'Online store',
      results: [{ action: 'create', table: 'incomes', income_category_id: salary.id }, { action: 'ignore' }],
    });
    addRule({ name: 'Household', category_id: household.id });
    const names = (options: Parameters<typeof services.rules.list>[0]) =>
      services.rules.list({ kind: ['custom'], ...options }).items.map((rule) => rule.name);

    expect(names({ result: ['ignore'] })).toEqual(['Online store']);
    expect(names({ result: ['incomes', 'expenses'] })).toEqual(['Household', 'Online store', 'Silpo groceries']);
    expect(names({ level: ['choice'] })).toEqual(['Online store']);
    expect(names({ level: ['suggestion'] })).toEqual(['Household']);
  });

  it('a Sure rule of one result keeps its auto approval and is read back with it, and a rule without it has it off', () => {
    const { services, addRule } = rulesSetup();

    const { id } = addRule({ name: 'Streaming', level: 'sure', auto_approve: true });
    const other = addRule({ name: 'Corner shops', level: 'sure' });

    expect(services.rules.get(id)).toMatchObject({ level: 'sure', auto_approve: true });
    expect(services.rules.get(other.id)).toMatchObject({ level: 'sure', auto_approve: false });
    expect(unwrap(services.rules.update(id, { priority: 5 }))).toMatchObject({ auto_approve: true });
    expect(unwrap(services.rules.update(other.id, { auto_approve: true }))).toMatchObject({ auto_approve: true });
  });

  it('auto approval is stored as off for a Suggestion and for a rule of several results, and a change of the level to Suggestion turns it off', () => {
    const { services, addRule, groceries } = rulesSetup();
    const several = [
      { action: 'create' as const, table: 'expenses' as const, category_id: groceries.id },
      { action: 'ignore' as const },
    ];

    expect(addRule({ name: 'Suggestion', level: 'suggestion', auto_approve: true }).auto_approve).toBe(false);
    expect(addRule({ name: 'Without a level', auto_approve: true }).auto_approve).toBe(false);
    expect(addRule({ name: 'Several', level: 'sure', results: several, auto_approve: true }).auto_approve).toBe(false);

    const { id } = addRule({ name: 'Streaming', level: 'sure', auto_approve: true });
    expect(unwrap(services.rules.update(id, { level: 'suggestion' })).auto_approve).toBe(false);
    expect(unwrap(services.rules.update(id, { level: 'sure' })).auto_approve).toBe(false);
    unwrap(services.rules.update(id, { auto_approve: true }));
    expect(unwrap(services.rules.update(id, { results: several })).auto_approve).toBe(false);
  });

  it('list sorts the rules by auto approval', () => {
    const { services, addRule } = rulesSetup();
    addRule({ name: 'A', level: 'sure', auto_approve: true });
    addRule({ name: 'B', level: 'sure' });
    addRule({ name: 'C', level: 'sure', auto_approve: true });
    const names = (sortOrder: 'asc' | 'desc') =>
      services.rules.list({ kind: ['custom'], sortBy: 'auto_approve', sortOrder }).items.map((rule) => rule.name);

    expect(names('asc')[0]).toBe('B');
    expect(names('desc')[2]).toBe('B');
  });

  it('a rule without a level is a suggestion, and one without enabled is enabled', () => {
    const { services, addRule } = rulesSetup();

    const { id } = addRule();

    expect(services.rules.get(id)).toMatchObject({ level: 'suggestion', enabled: true });
  });

  it('a rule is stored with its priority, 0 when not sent, a negative one too, and a priority with decimals fails', () => {
    const { services, input, addRule } = rulesSetup();

    const plain = addRule({ name: 'Plain' });
    const general = addRule({ name: 'General', priority: -10 });
    const fees = addRule({ name: 'Fees', priority: 50 });

    expect(services.rules.get(plain.id)?.priority).toBe(0);
    expect(services.rules.get(general.id)?.priority).toBe(-10);
    expect(services.rules.get(fees.id)?.priority).toBe(50);
    expect(services.rules.create(input({ name: 'Half', priority: 1.5 }))).toEqual({
      ok: false,
      issues: [{ field: 'priority', message: 'Priority must be a whole number' }],
    });
    expect(services.rules.create(input({ name: 'Minus', priority: '-' as never }))).toEqual({
      ok: false,
      issues: [{ field: 'priority', message: 'Invalid priority: -. Expected format: number' }],
    });
  });

  it('list sorts the rules by priority', () => {
    const { services, addRule } = rulesSetup();
    addRule({ name: 'Shop', priority: 0 });
    addRule({ name: 'Fees', priority: 50 });
    addRule({ name: 'General', priority: -10 });

    const names = services.rules
      .list({ kind: ['custom'], sortBy: 'priority', sortOrder: 'desc' })
      .items.map((rule) => rule.name);

    expect(names).toEqual(['Fees', 'Shop', 'General']);
  });

  it('a rule without a name, or with the name of another rule ignoring case, fails on name, and one without a condition on conditions with A rule needs a condition', () => {
    const { services, input, addRule } = rulesSetup();
    addRule({ name: 'Silpo groceries' });

    expect(services.rules.create(input({ name: '' }))).toMatchObject({
      ok: false,
      issues: [{ field: 'name', message: 'Name is required' }],
    });
    expect(services.rules.create(input({ name: '  SILPO groceries ' }))).toMatchObject({
      ok: false,
      issues: [{ field: 'name', message: 'Rule "SILPO groceries" already exists' }],
    });
    expect(services.rules.create(input({ name: 'Other', conditions: [] }))).toMatchObject({
      ok: false,
      issues: [{ field: 'conditions', message: 'A rule needs a condition' }],
    });
  });

  it('a condition with an operator its field does not take fails on conditions, naming the condition', () => {
    const { services, input } = rulesSetup();

    const result = services.rules.create(
      input({
        conditions: [
          { field: 'description', operator: 'contains', values: ['silpo'] },
          { field: 'date', operator: 'contains', values: ['2026'] },
        ],
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      issues: [{ field: 'conditions', message: 'Condition 2: Date does not take "contains"' }],
    });
  });

  it('a condition with values of another kind, or not as many as its operator takes, fails on conditions', () => {
    const { services, input } = rulesSetup();
    const issue = (condition: RuleInput['conditions'][number]) => {
      const result = services.rules.create(input({ conditions: [condition] }));
      return result.ok ? undefined : result.issues[0];
    };

    expect(issue({ field: 'amount', operator: 'equals', values: ['ten'] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: operator "equals" takes only numbers',
    });
    expect(issue({ field: 'date', operator: 'after', values: ['10.03.2026'] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: Date takes dates as YYYY-MM-DD',
    });
    expect(issue({ field: 'amount', operator: 'between', values: [1] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: operator "between" takes two values',
    });
    expect(issue({ field: 'bank_category', operator: 'is not between', values: [1] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: operator "is not between" takes two values',
    });
    expect(issue({ field: 'bank_category', operator: 'is not between', values: [4999, 4000] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: operator "is not between" takes the smaller value first',
    });
    expect(issue({ field: 'bank_category', operator: 'is greater or equal', values: ['5411'] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: operator "is greater or equal" takes only numbers',
    });
    expect(issue({ field: 'date', operator: 'is not between', values: ['2026-03-01', '2026-03-31'] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: Date does not take "is not between"',
    });
    expect(issue({ field: 'description', operator: 'is empty', values: ['x'] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: operator "is empty" takes no value',
    });
    expect(issue({ field: 'currency', operator: 'is one of', values: [] })).toEqual({
      field: 'conditions',
      message: 'Condition 1: operator "is one of" takes one value or more',
    });
  });

  it('a value repeated in a list of a condition is stored once, and both equal ends of between are kept', () => {
    const { services, input } = rulesSetup();

    const rule = unwrap(
      services.rules.create(
        input({
          conditions: [
            { field: 'description', operator: 'contains one of', values: ['SILPO', 'LIDL', 'SILPO'] },
            { field: 'amount', operator: 'between', values: [-50, -50] },
          ],
        }),
      ),
    );

    expect(services.rules.get(rule.id)?.conditions).toEqual([
      { field: 'description', operator: 'contains one of', values: ['SILPO', 'LIDL'] },
      { field: 'amount', operator: 'between', values: [-50, -50] },
    ]);
  });

  it('between with the larger value first fails on conditions, and equal ends are stored', () => {
    const { services, input } = rulesSetup();
    const issue = (condition: RuleInput['conditions'][number]) => {
      const result = services.rules.create(input({ name: condition.field, conditions: [condition] }));
      return result.ok ? undefined : result.issues[0];
    };
    const reversed = (name: string) => ({
      field: 'conditions',
      message: `Condition 1: operator "between" takes the ${name} first`,
    });

    expect(issue({ field: 'amount', operator: 'between', values: [100, 50] })).toEqual(reversed('smaller value'));
    expect(issue({ field: 'date', operator: 'between', values: ['2026-12-31', '2026-01-01'] })).toEqual(
      reversed('earlier date'),
    );
    expect(issue({ field: 'bank_category', operator: 'between', values: [3299, 3000] })).toEqual(
      reversed('smaller value'),
    );
    expect(issue({ field: 'amount', operator: 'between', values: [-50, -50] })).toBeUndefined();
  });

  it('a text field offers the text operators in their order, then the number ones, a number field the number ones first, and a choice field is one of and is not one of', () => {
    const { services } = rulesSetup();
    const operators = (field: string) =>
      services.rules.conditionFields().find((each) => each.value === field)?.operators;

    expect(operators('description')).toEqual([
      'is',
      'is not',
      'is one of',
      'is not one of',
      'is empty',
      'is not empty',
      'contains',
      'does not contain',
      'contains one of',
      'does not contain any of',
      'starts with',
      'does not start with',
      'starts with one of',
      'does not start with any of',
      'ends with',
      'does not end with',
      'ends with one of',
      'does not end with any of',
      'equals',
      'does not equal',
      'greater than',
      'less than',
      'between',
      'is less or equal',
      'is greater or equal',
      'is not between',
    ]);
    expect(operators('institution')).toEqual(['is one of', 'is not one of']);
    expect(operators('amount')).toEqual([
      'equals',
      'does not equal',
      'greater than',
      'less than',
      'between',
      'is less or equal',
      'is greater or equal',
      'is not between',
      'is empty',
      'is not empty',
      'is',
      'is not',
      'is one of',
      'is not one of',
      'contains',
      'does not contain',
      'contains one of',
      'does not contain any of',
      'starts with',
      'does not start with',
      'starts with one of',
      'does not start with any of',
      'ends with',
      'does not end with',
      'ends with one of',
      'does not end with any of',
    ]);
    expect(operators('date')).toEqual(['before', 'after', 'between']);
  });

  it('a number operator takes numbers and a text operator text, on a text field and on a number field', () => {
    const { services, input } = rulesSetup();
    const issue = (condition: RuleInput['conditions'][number]) => {
      const result = services.rules.create(input({ conditions: [condition] }));
      return result.ok ? undefined : result.issues[0]?.message;
    };

    expect(issue({ field: 'bank_category', operator: 'between', values: ['3000', 3299] })).toBe(
      'Condition 1: operator "between" takes only numbers',
    );
    expect(issue({ field: 'amount', operator: 'ends with', values: [99] })).toBe(
      'Condition 1: operator "ends with" takes only text',
    );
    expect(issue({ field: 'amount', operator: 'ends with', values: ['.99'] })).toBeUndefined();
    expect(
      services.rules.create(
        input({ name: 'MCC', conditions: [{ field: 'bank_category', operator: 'between', values: [3000, 3299] }] }),
      ),
    ).toMatchObject({ ok: true });
  });

  it('an operator of one value takes exactly one value, and an operator of a list one or more', () => {
    const { services, input } = rulesSetup();
    const issue = (condition: RuleInput['conditions'][number]) => {
      const result = services.rules.create(input({ conditions: [condition] }));
      return result.ok ? undefined : result.issues[0]?.message;
    };

    expect(issue({ field: 'description', operator: 'does not start with', values: ['a', 'b'] })).toBe(
      'Condition 1: operator "does not start with" takes one value',
    );
    expect(issue({ field: 'description', operator: 'contains one of', values: [] })).toBe(
      'Condition 1: operator "contains one of" takes one value or more',
    );
    expect(issue({ field: 'currency', operator: 'contains one of', values: ['EUR'] })).toBe(
      'Condition 1: Currency does not take "contains one of"',
    );
    expect(issue({ field: 'description', operator: 'ends with one of', values: ['a', 'b'] })).toBeUndefined();
  });

  it('a condition that names an institution or an account that does not exist fails on conditions', () => {
    const { services, input } = rulesSetup();

    expect(
      services.rules.create(input({ conditions: [{ field: 'institution', operator: 'is one of', values: [99] }] })),
    ).toMatchObject({
      ok: false,
      issues: [{ field: 'conditions', message: 'Condition 1: Institution 99 does not exist' }],
    });
    expect(
      services.rules.create(input({ conditions: [{ field: 'account', operator: 'is not one of', values: [98] }] })),
    ).toMatchObject({
      ok: false,
      issues: [{ field: 'conditions', message: 'Condition 1: Account 98 does not exist' }],
    });
  });

  it('an expense rule needs a category, an income rule an income category', () => {
    const { services, input } = rulesSetup();

    expect(services.rules.create(input({ table: 'expenses', category_id: undefined }))).toMatchObject({
      ok: false,
      issues: [{ field: 'results', message: 'Result 1: Category is required' }],
    });
    expect(services.rules.create(input({ table: 'incomes', category_id: undefined }))).toMatchObject({
      ok: false,
      issues: [{ field: 'results', message: 'Result 1: Income category is required' }],
    });
  });

  it('a tax rule and a commission rule take unknown for a type or a base that is not sent', () => {
    const { services, addRule } = rulesSetup();

    const tax = addRule({ name: 'Tax', table: 'taxes', tax_type: 'military' });
    const commission = addRule({ name: 'Fee', table: 'commissions' });

    expect(services.rules.get(tax.id)?.results).toMatchObject([{ tax_type: 'military', tax_base: 'unknown' }]);
    expect(services.rules.get(commission.id)?.results).toMatchObject([{ commission_type: 'unknown' }]);
  });

  it('a rule keeps no value of another table, and a rule of Ignore no table and no value', () => {
    const { services, salary, addRule } = rulesSetup();

    const income = addRule({ name: 'Salary', table: 'incomes', income_category_id: salary.id, tax_type: 'tax' });
    const ignore = addRule({ name: 'Zero', action: 'ignore', table: 'expenses' });

    expect(services.rules.get(income.id)?.results).toMatchObject([
      { table: 'incomes', income_category_id: salary.id, category_id: null, tax_type: null },
    ]);
    expect(services.rules.get(ignore.id)?.results).toMatchObject([
      { action: 'ignore', table: null, category_id: null },
    ]);

    unwrap(
      services.rules.update(income.id, {
        results: [{ action: 'create', table: 'taxes', income_category_id: salary.id }],
      }),
    );
    expect(services.rules.get(income.id)?.results).toMatchObject([
      { table: 'taxes', income_category_id: null, tax_type: 'unknown', tax_base: 'unknown' },
    ]);
  });

  it('an update replaces the conditions of a rule', () => {
    const { services, addRule } = rulesSetup();
    const { id } = addRule({
      conditions: [
        { field: 'description', operator: 'contains', values: ['silpo'] },
        { field: 'amount', operator: 'less than', values: [0] },
      ],
    });

    unwrap(
      services.rules.update(id, { conditions: [{ field: 'counterparty', operator: 'is', values: ['Silpo-Food'] }] }),
    );

    expect(services.rules.get(id)?.conditions).toEqual([
      { field: 'counterparty', operator: 'is', values: ['Silpo-Food'] },
    ]);
  });

  it('a rule may have several conditions on one field', () => {
    const { services, addRule } = rulesSetup();

    const { id } = addRule({
      conditions: [
        { field: 'description', operator: 'contains', values: ['silpo'] },
        { field: 'description', operator: 'does not contain', values: ['pharmacy'] },
      ],
    });

    expect(services.rules.get(id)?.conditions).toHaveLength(2);
  });

  it('list filters by table, action, level, and enabled, searches in the name and the values of the conditions, and sorts by name, enabled, result, and level', () => {
    const { services, mono, salary, household, addRule } = rulesSetup();
    addRule({ name: 'Silpo groceries', level: 'sure' });
    addRule({
      name: 'At Monobank',
      category_id: household.id,
      conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id] }],
      enabled: false,
    });
    addRule({
      name: 'Monthly salary',
      conditions: [{ field: 'description', operator: 'contains', values: ['wage'] }],
      table: 'incomes',
      income_category_id: salary.id,
      level: 'sure',
    });
    addRule({
      name: 'Zero amount',
      action: 'ignore',
      conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
    });
    const names = (options: Parameters<typeof services.rules.list>[0]) =>
      services.rules.list({ kind: ['custom'], ...options }).items.map((rule) => rule.name);

    expect(names({})).toEqual(['At Monobank', 'Monthly salary', 'Silpo groceries', 'Zero amount']);
    expect(names({ result: ['expenses'] })).toEqual(['At Monobank', 'Silpo groceries']);
    expect(names({ result: ['ignore'] })).toEqual(['Zero amount']);
    expect(names({ result: ['incomes', 'ignore'] })).toEqual(['Monthly salary', 'Zero amount']);
    expect(names({ level: ['sure'] })).toEqual(['Monthly salary', 'Silpo groceries']);
    expect(names({ enabled: 'no' })).toEqual(['At Monobank']);
    expect(names({ search: 'salary' })).toEqual(['Monthly salary']);
    expect(names({ search: 'WAGE' })).toEqual(['Monthly salary']);
    expect(names({ search: 'SILPO' })).toEqual(['Silpo groceries']);
    expect(names({ search: 'monobank' })).toEqual(['At Monobank']);
    expect(names({ sortBy: 'name', sortOrder: 'desc' })).toEqual([
      'Zero amount',
      'Silpo groceries',
      'Monthly salary',
      'At Monobank',
    ]);
    expect(names({ sortBy: 'enabled' })[0]).toBe('At Monobank');
    expect(names({ sortBy: 'result' })).toEqual(['Silpo groceries', 'At Monobank', 'Zero amount', 'Monthly salary']);
    expect(names({ sortBy: 'level', sortOrder: 'desc' })).toEqual([
      'Monthly salary',
      'Silpo groceries',
      'At Monobank',
      'Zero amount',
    ]);
  });

  it('a delete and a batch delete remove rules with their conditions', () => {
    const { services, addRule } = rulesSetup();
    const one = addRule({ name: 'One' });
    const two = addRule({ name: 'Two' });
    const three = addRule({ name: 'Three' });

    expect(unwrap(services.rules.delete(one.id))).toEqual({ deleted: 1 });
    expect(unwrap(services.rules.batchDelete([two.id, three.id]))).toMatchObject({ deleted: 2, failed: 0 });
    expect(services.rules.list({ kind: ['custom'] }).items).toEqual([]);
    // A rule of a name that was deleted is stored again, with only its own conditions.
    const again = unwrap(services.rules.create({ ...addRuleInput(), name: 'One' }));
    expect(services.rules.get(again.id)?.conditions).toHaveLength(1);
  });

  it('an institution of a condition that is deleted later stays in the condition as Deleted', () => {
    const { services, privat, addRule } = rulesSetup();
    const { id } = addRule({ conditions: [{ field: 'institution', operator: 'is one of', values: [privat.id] }] });

    unwrap(services.institutions.delete(privat.id));

    const [condition] = services.rules.get(id)?.conditions ?? [];
    expect(condition).toEqual({ field: 'institution', operator: 'is one of', values: [privat.id] });
    expect(reasonOf(condition, services.rules.names())).toBe('Institution is one of Deleted');
    expect(unwrap(services.rules.update(id, { enabled: false, name: 'Silpo at Privat' }))).toMatchObject({
      enabled: false,
      conditions: [condition],
    });
    expect(services.rules.update(id, { conditions: [{ ...condition, values: [privat.id, 99] }] })).toMatchObject({
      ok: false,
      issues: [{ field: 'conditions', message: 'Condition 1: Institution 99 does not exist' }],
    });
  });
  it('a rule is listed with the number of pending transactions it is a candidate for, and how many of them have Several matches, and sorts by both', () => {
    const { services, mono, black, addRule } = rulesSetup();
    importInto(services, mono.id, black.id, [
      HEADER,
      row({ bank_description: 'SILPO 1', original_amount: '-45' }),
      row({ bank_description: 'SILPO 2', original_amount: '-20' }),
      row({ bank_description: 'ATB', original_amount: '-10' }),
    ]);
    const silpo = addRule({ name: 'Silpo' });
    const small = addRule({
      name: 'Small',
      conditions: [{ field: 'amount', operator: 'greater than', values: [-30] }],
      action: 'ignore',
    });
    addRule({ name: 'None', conditions: [{ field: 'description', operator: 'is', values: ['Rent'] }] });
    const counts = (options: Parameters<typeof services.rules.list>[0] = {}) =>
      services.rules
        .list({ kind: ['custom'], ...options })
        .items.map(({ name, pending, conflicts }) => [name, pending, conflicts]);

    expect(counts()).toEqual([
      ['None', 0, 0],
      ['Silpo', 2, 1],
      ['Small', 2, 1],
    ]);
    expect(services.rules.get(silpo.id)).toMatchObject({ pending: 2, conflicts: 1 });
    expect(services.rules.get(small.id)).toMatchObject({ pending: 2, conflicts: 1 });
    expect(counts({ sortBy: 'pending', sortOrder: 'desc' }).map(([name]) => name)).toEqual(['Silpo', 'Small', 'None']);
    expect(counts({ sortBy: 'conflicts', sortOrder: 'asc' }).map(([name]) => name)).toEqual(['None', 'Silpo', 'Small']);
  });

  it('a rule is saved with the result Transfer of type transfer or atm, and is listed as Transfer or Transfer · ATM', () => {
    const { services, addRule } = rulesSetup();

    const transfer = addRule({ name: 'Own cards', table: 'transfers', transfer_type: 'transfer' });
    const atm = addRule({ name: 'Cash', table: 'transfers', transfer_type: 'atm', level: 'sure' });

    expect(services.rules.get(transfer.id)).toMatchObject({
      result: 'Transfer',
      results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer', label: 'Transfer' }],
    });
    expect(services.rules.get(atm.id)).toMatchObject({
      result: 'Transfer · ATM',
      level: 'sure',
      results: [{ table: 'transfers', transfer_type: 'atm', label: 'Transfer · ATM' }],
    });
  });

  it('a result Transfer keeps no value of another table, and another result keeps no transfer type', () => {
    const { services, addRule, groceries } = rulesSetup();

    const transfer = addRule({
      name: 'Own cards',
      table: 'transfers',
      transfer_type: 'atm',
      category_id: groceries.id,
      commission_type: 'banking',
    });
    const expense = addRule({ name: 'Shop', transfer_type: 'atm' });
    const plain = addRule({ name: 'Plain', table: 'transfers', transfer_type: undefined });

    expect(services.rules.get(transfer.id)?.results).toEqual([
      expect.objectContaining({ table: 'transfers', transfer_type: 'atm', category_id: null, commission_type: null }),
    ]);
    expect(services.rules.get(expense.id)?.results).toEqual([
      expect.objectContaining({ table: 'expenses', category_id: groceries.id, transfer_type: null }),
    ]);
    expect(services.rules.get(plain.id)?.results).toEqual([
      expect.objectContaining({ table: 'transfers', transfer_type: 'transfer' }),
    ]);
  });

  it('the filter by result keeps the rules with a result Transfer', () => {
    const { services, addRule } = rulesSetup();
    addRule({ name: 'Shop' });
    addRule({
      name: 'Own cards',
      results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }, { action: 'ignore' }],
    });

    expect(services.rules.list({ result: ['transfers'] }).items.map((rule) => rule.name)).toEqual(['Own cards']);
  });

  it('a result Investment or Crypto Investment is stored with no value of another table, under its label', () => {
    const { services, addRule, groceries } = rulesSetup();
    const others = { category_id: groceries.id, commission_type: 'broker', transfer_type: 'atm' } as const;

    const stock = addRule({ name: 'Trades', table: 'investments', ...others });
    const coin = addRule({ name: 'Orders', table: 'crypto_investments', ...others });

    const none = {
      category_id: null,
      income_category_id: null,
      tax_type: null,
      tax_base: null,
      commission_type: null,
      transfer_type: null,
    };
    expect(services.rules.get(stock.id)).toMatchObject({
      result: 'Investment',
      results: [{ table: 'investments', label: 'Investment', ...none }],
    });
    expect(services.rules.get(coin.id)).toMatchObject({
      result: 'Crypto Investment',
      results: [{ table: 'crypto_investments', label: 'Crypto Investment', ...none }],
    });
    expect(services.rules.list({ result: ['investments'] }).items.map((rule) => rule.name)).toEqual(['Trades']);
    expect(services.rules.list({ result: ['crypto_investments'] }).items.map((rule) => rule.name)).toEqual(['Orders']);
  });
});

/** A rule of one condition, as `create` takes it. */
function addRuleInput(): RuleInput {
  return {
    name: 'Rule',
    conditions: [{ field: 'description', operator: 'contains', values: ['silpo'] }],
    results: [{ action: 'ignore' }],
  };
}
