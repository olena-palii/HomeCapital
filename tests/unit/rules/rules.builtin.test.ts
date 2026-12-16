import { describe, expect, it } from 'vitest';
import { rulesSetup, unwrap } from './helpers';

/** The stored built-in rule of a kind. */
function builtIn(services: ReturnType<typeof rulesSetup>['services'], kind: string) {
  const rule = services.rules.list({ size: 100 }).items.find((each) => each.kind === kind);
  if (!rule) throw new Error(`No built-in rule ${kind}`);
  return rule;
}

describe('RuleService: built-in rules', () => {
  it('a new database lists Opposite side of transfer, Opposite side of cash transfer, Refund of operation, Commission of transaction, Tax withheld of income, Vacations, and Debt repayment first, enabled, at priority 80, Refund of operation at 70, Vacations at 0, and Debt repayment at -1, with their first limits', () => {
    const { services, addRule } = rulesSetup();
    addRule({ name: 'A shop' });

    const rules = services.rules.list({ size: 100 }).items.map((rule) => ({
      name: rule.name,
      kind: rule.kind,
      enabled: rule.enabled,
      priority: rule.priority,
      exact_days: rule.exact_days,
      close_days: rule.close_days,
      close_percent: rule.close_percent,
    }));

    expect(rules).toEqual([
      {
        name: 'Opposite side of transfer',
        kind: 'transfer',
        enabled: true,
        priority: 80,
        exact_days: 2,
        close_days: 10,
        close_percent: 3,
      },
      {
        name: 'Opposite side of cash transfer',
        kind: 'cash',
        enabled: true,
        priority: 80,
        exact_days: 2,
        close_days: 10,
        close_percent: 3,
      },
      {
        name: 'Refund of operation',
        kind: 'refund',
        enabled: true,
        priority: 70,
        exact_days: 30,
        close_days: 90,
        close_percent: null,
      },
      {
        name: 'Commission of transaction',
        kind: 'commission',
        enabled: true,
        priority: 80,
        exact_days: null,
        close_days: 0,
        close_percent: 10,
      },
      {
        name: 'Tax withheld of income',
        kind: 'tax',
        enabled: true,
        priority: 80,
        exact_days: 0,
        close_days: 3,
        close_percent: null,
      },
      {
        name: 'Vacations',
        kind: 'vacation',
        enabled: true,
        priority: 0,
        exact_days: null,
        close_days: null,
        close_percent: null,
      },
      {
        name: 'Debt repayment',
        kind: 'debt',
        enabled: true,
        priority: -1,
        exact_days: null,
        close_days: null,
        close_percent: 5,
      },
      {
        name: 'A shop',
        kind: 'custom',
        enabled: true,
        priority: 0,
        exact_days: null,
        close_days: null,
        close_percent: null,
      },
    ]);
  });

  it('a built-in rule is listed with its fixed result, the level By match, and no results of its own, and Vacations with No category and the level Choice', () => {
    const { services } = rulesSetup();

    const rules = services.rules
      .list({ size: 100 })
      .items.map(({ name, result, level, results }) => ({ name, result, level, results }));

    expect(rules).toEqual([
      { name: 'Opposite side of transfer', result: 'Transfer to it', level: 'match', results: [] },
      { name: 'Opposite side of cash transfer', result: 'Transfer to it', level: 'match', results: [] },
      { name: 'Refund of operation', result: 'Refund linked', level: 'match', results: [] },
      { name: 'Commission of transaction', result: 'Commission linked', level: 'match', results: [] },
      { name: 'Tax withheld of income', result: 'Tax linked', level: 'match', results: [] },
      { name: 'Vacations', result: 'No category', level: 'choice', results: [] },
      { name: 'Debt repayment', result: 'Repayment linked', level: 'match', results: [] },
    ]);
  });

  it('the filter kind keeps the built-in rules, or the rules of the user', () => {
    const { services, addRule } = rulesSetup();
    addRule({ name: 'A shop' });
    const names = (kind: ('builtin' | 'custom')[]) =>
      services.rules.list({ kind, size: 100 }).items.map((rule) => rule.name);

    expect(names(['builtin'])).toEqual([
      'Opposite side of transfer',
      'Opposite side of cash transfer',
      'Refund of operation',
      'Commission of transaction',
      'Tax withheld of income',
      'Vacations',
      'Debt repayment',
    ]);
    expect(names(['custom'])).toEqual(['A shop']);
    expect(names(['builtin', 'custom'])).toHaveLength(8);
  });

  it('update of a built-in rule changes enabled, priority, its limits, and its conditions', () => {
    const { services, mono } = rulesSetup();
    const { id } = builtIn(services, 'transfer');

    const updated = unwrap(
      services.rules.update(id, {
        enabled: false,
        priority: 60,
        exact_days: 1,
        close_days: 5,
        close_percent: 2,
        conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id] }],
      }),
    );

    expect(updated).toMatchObject({
      name: 'Opposite side of transfer',
      kind: 'transfer',
      enabled: false,
      priority: 60,
      exact_days: 1,
      close_days: 5,
      close_percent: 2,
      conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id] }],
      result: 'Transfer to it',
      results: [],
    });
  });

  it('update of a built-in rule changes its auto approval, and Remove All Data turns it off', () => {
    const { services } = rulesSetup();
    const { id } = builtIn(services, 'transfer');
    expect(services.rules.get(id)?.auto_approve).toBe(false);

    expect(unwrap(services.rules.update(id, { auto_approve: true })).auto_approve).toBe(true);
    expect(unwrap(services.rules.update(id, { exact_days: 1 })).auto_approve).toBe(true);

    unwrap(services.dataTransfer.removeAll());
    expect(services.rules.get(id)).toMatchObject({ auto_approve: false, exact_days: 2 });
  });

  it('a built-in rule is saved without a condition', () => {
    const { services, mono } = rulesSetup();
    const { id } = builtIn(services, 'refund');
    unwrap(
      services.rules.update(id, {
        conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id] }],
      }),
    );

    const updated = unwrap(services.rules.update(id, { conditions: [] }));

    expect(updated.conditions).toEqual([]);
  });

  it('update of a built-in rule with a name, a result, or a level fails with A built-in rule keeps its name and its result', () => {
    const { services, groceries } = rulesSetup();
    const { id } = builtIn(services, 'commission');
    const failed = { ok: false, issues: [{ message: 'A built-in rule keeps its name and its result' }] };

    expect(services.rules.update(id, { name: 'Fees' })).toEqual(failed);
    expect(
      services.rules.update(id, { results: [{ action: 'create', table: 'expenses', category_id: groceries.id }] }),
    ).toEqual(failed);
    expect(services.rules.update(id, { level: 'sure' })).toEqual(failed);
    expect(builtIn(services, 'commission')).toMatchObject({ name: 'Commission of transaction', results: [] });
  });

  it('close days below exact days fail with Close days cannot be below exact days', () => {
    const { services } = rulesSetup();
    const { id } = builtIn(services, 'refund');

    expect(services.rules.update(id, { exact_days: 40, close_days: 20 })).toEqual({
      ok: false,
      issues: [{ field: 'close_days', message: 'Close days cannot be below exact days' }],
    });
    expect(services.rules.update(id, { exact_days: 95 })).toMatchObject({
      ok: false,
      issues: [{ field: 'close_days', message: 'Close days cannot be below exact days' }],
    });
    expect(unwrap(services.rules.update(id, { exact_days: 20, close_days: 20 }))).toMatchObject({
      exact_days: 20,
      close_days: 20,
    });
  });

  it('a limit that is not a whole number of its range fails on its field', () => {
    const { services } = rulesSetup();
    const { id } = builtIn(services, 'transfer');
    const issueOf = (patch: Record<string, unknown>) => {
      const result = services.rules.update(id, patch);
      return result.ok ? null : result.issues[0];
    };

    expect(issueOf({ exact_days: 1.5 })).toEqual({
      field: 'exact_days',
      message: 'Exact days must be a whole number of 0 or more',
    });
    expect(issueOf({ close_days: -1 })).toEqual({
      field: 'close_days',
      message: 'Close days must be a whole number of 0 or more',
    });
    expect(issueOf({ close_percent: 101 })).toEqual({
      field: 'close_percent',
      message: 'Close percent must be a whole number from 0 to 100',
    });
    expect(issueOf({ close_percent: null })).toEqual({
      field: 'close_percent',
      message: 'Close percent must be a whole number from 0 to 100',
    });
    expect(builtIn(services, 'transfer')).toMatchObject({ exact_days: 2, close_days: 10, close_percent: 3 });
  });

  it('a limit sent for a rule of the user, and a limit a built-in rule does not have (a percent of Tax withheld of income, exact days of Commission of transaction), is not kept', () => {
    const { services, addRule } = rulesSetup();
    const created = addRule({ exact_days: 3, close_days: 5, close_percent: 4 } as never);
    const updated = unwrap(services.rules.update(created.id, { exact_days: 3, close_days: 5, close_percent: 4 }));
    const tax = unwrap(
      services.rules.update(builtIn(services, 'tax').id, { exact_days: 1, close_days: 5, close_percent: 4 }),
    );
    const commission = unwrap(services.rules.update(builtIn(services, 'commission').id, { exact_days: 2 }));
    const limits = ({ exact_days, close_days, close_percent }: typeof tax) => ({
      exact_days,
      close_days,
      close_percent,
    });

    expect(limits(created)).toEqual({ exact_days: null, close_days: null, close_percent: null });
    expect(limits(updated)).toEqual({ exact_days: null, close_days: null, close_percent: null });
    expect(limits(tax)).toEqual({ exact_days: 1, close_days: 5, close_percent: null });
    expect(limits(commission)).toEqual({ exact_days: null, close_days: 0, close_percent: 10 });
  });

  it('create never makes a built-in rule, whatever kind is sent', () => {
    const { services, input } = rulesSetup();

    const created = unwrap(services.rules.create({ ...input(), kind: 'transfer' } as never));

    expect(created).toMatchObject({ kind: 'custom', result: 'Expense · Groceries' });
    expect(services.rules.list({ kind: ['builtin'] }).items).toHaveLength(7);
  });

  it('delete of a built-in rule fails naming it, and batchDelete skips the built-in rules and answers how many', () => {
    const { services, addRule } = rulesSetup();
    const own = addRule();

    expect(services.rules.delete(builtIn(services, 'refund').id)).toEqual({
      ok: false,
      issues: [{ message: 'Built-in rule "Refund of operation" cannot be deleted' }],
    });
    expect(unwrap(services.rules.batchDelete({}))).toMatchObject({ deleted: 1, failed: 7 });
    expect(services.rules.get(own.id)).toBeNull();
    expect(services.rules.list({ size: 100 }).items).toHaveLength(7);
  });

  it('a rule of the user cannot take the name of a built-in rule', () => {
    const { services, addRule, input } = rulesSetup();
    const own = addRule();

    expect(services.rules.create(input({ name: ' refund of operation ' }))).toMatchObject({
      ok: false,
      issues: [{ field: 'name', message: 'Rule "refund of operation" already exists' }],
    });
    expect(services.rules.update(own.id, { name: 'Tax withheld of income' })).toMatchObject({ ok: false });
  });

  describe('Vacations', () => {
    /** `rulesSetup` with the category Vacation and `set`, which changes Vacations. */
    function vacationsSetup() {
      const base = rulesSetup();
      const vacation = unwrap(base.services.categories.create({ name: 'Vacation' }));
      const { id } = builtIn(base.services, 'vacation');
      const set = (patch: Record<string, unknown>) => base.services.rules.update(id, patch);
      return { ...base, vacation, id, set };
    }
    const july = { date_from: '2027-07-01', date_to: '2027-07-14' };
    const winter = { date_from: '2026-12-24', date_to: '2026-12-31' };

    it('a new database has Vacations enabled, the sixth built-in rule, with no category, no categories, no periods, and the result No category', () => {
      const { services } = rulesSetup();

      expect(services.rules.list({ kind: ['builtin'] }).items[5]).toMatchObject({
        name: 'Vacations',
        kind: 'vacation',
        enabled: true,
        level: 'choice',
        result: 'No category',
        results: [],
        vacation_category_ids: [],
        periods: [],
        conditions: [],
      });
    });

    it('update of Vacations stores the result category, the categories, the periods, and the conditions, and a field not sent stays', () => {
      const { groceries, household, vacation, set } = vacationsSetup();
      const conditions = [{ field: 'description', operator: 'does not contain', values: ['rent'] }];

      const updated = unwrap(
        set({ category_id: vacation.id, category_ids: [household.id, groceries.id], periods: [july], conditions }),
      );
      const disabled = unwrap(set({ enabled: false }));

      const stored = {
        name: 'Vacations',
        result: 'Expense · Vacation',
        results: [{ action: 'create', table: 'expenses', category_id: vacation.id }],
        vacation_category_ids: [groceries.id, household.id],
        periods: [july],
        conditions,
      };
      expect(updated).toMatchObject({ ...stored, enabled: true });
      expect(disabled).toMatchObject({ ...stored, enabled: false });
      expect(unwrap(set({ category_id: null }))).toMatchObject({ result: 'No category', results: [], periods: [july] });
    });

    it('the periods are listed with the latest first date first', () => {
      const { set } = vacationsSetup();
      const spring = { date_from: '2027-03-01', date_to: '2027-08-01' };

      expect(unwrap(set({ periods: [winter, july, spring] })).periods).toEqual([july, spring, winter]);
    });

    it('a category that is not stored fails Category not found, as the result and in the categories', () => {
      const { groceries, set, id, services } = vacationsSetup();
      const failed = { ok: false, issues: [{ message: 'Category not found' }] };

      expect(set({ category_id: 9999 })).toMatchObject({ ok: false, issues: [{ field: 'category_id' }] });
      expect(set({ category_id: 9999 })).toMatchObject(failed);
      expect(set({ category_ids: [groceries.id, 9999] })).toMatchObject(failed);
      expect(set({ category_ids: [groceries.id, 9999] })).toMatchObject({ issues: [{ field: 'category_ids' }] });
      expect(services.rules.get(id)).toMatchObject({ results: [], vacation_category_ids: [] });
    });

    it('a wrong date fails Date is not valid, a last date before the first The last date is before the first, and the same period twice The period is listed twice', () => {
      const { set, id, services } = vacationsSetup();
      const failed = (message: string) => ({ ok: false, issues: [{ field: 'periods', message }] });

      expect(set({ periods: [{ date_from: '2027-02-30', date_to: '2027-03-01' }] })).toEqual(
        failed('Date is not valid'),
      );
      expect(set({ periods: [{ date_from: '2027-07-01', date_to: 'soon' }] })).toEqual(failed('Date is not valid'));
      expect(set({ periods: [{ date_from: '2027-07-01' }] })).toEqual(failed('Date is not valid'));
      expect(set({ periods: [{ date_from: '2027-07-14', date_to: '2027-07-01' }] })).toEqual(
        failed('The last date is before the first'),
      );
      expect(set({ periods: [july, winter, july] })).toEqual(failed('The period is listed twice'));
      expect(
        unwrap(set({ periods: [{ date_from: '2027-07-01', date_to: '2027-07-01' }, winter] })).periods,
      ).toHaveLength(2);
      expect(services.rules.get(id)?.periods).toHaveLength(2);
    });

    it('a name, a priority, a limit, a level, or results sent to Vacations fail A built-in rule keeps its name and its result', () => {
      const { groceries, set } = vacationsSetup();
      const failed = { ok: false, issues: [{ message: 'A built-in rule keeps its name and its result' }] };

      expect(set({ name: 'Trips' })).toEqual(failed);
      expect(set({ priority: 5 })).toEqual(failed);
      expect(set({ exact_days: 1 })).toEqual(failed);
      expect(set({ level: 'sure' })).toEqual(failed);
      expect(set({ results: [{ action: 'create', table: 'expenses', category_id: groceries.id }] })).toEqual(failed);
    });

    it('auto approval sent to Vacations fails with A built-in rule keeps its name and its result', () => {
      const { set, id, services } = vacationsSetup();

      expect(set({ auto_approve: true })).toEqual({
        ok: false,
        issues: [{ message: 'A built-in rule keeps its name and its result' }],
      });
      expect(services.rules.get(id)?.auto_approve).toBe(false);
    });

    it('categories, periods, or a result category sent to another rule fail', () => {
      const { services, groceries, addRule } = vacationsSetup();
      const own = addRule();
      const transfer = builtIn(services, 'transfer');
      const failed = { ok: false, issues: [{ message: 'Only Vacations has categories and periods' }] };

      for (const patch of [{ category_id: groceries.id }, { category_ids: [groceries.id] }, { periods: [july] }]) {
        expect(services.rules.update(own.id, patch as never)).toEqual(failed);
        expect(services.rules.update(transfer.id, patch as never)).toEqual(failed);
      }
      expect(services.rules.create({ ...own, name: 'Other', periods: [july] } as never)).toEqual(failed);
    });

    it('Remove All Data gives Vacations no category, no categories, no periods, and no conditions', () => {
      const { services, groceries, vacation, set, id } = vacationsSetup();
      unwrap(
        set({
          enabled: false,
          category_id: vacation.id,
          category_ids: [groceries.id],
          periods: [july],
          conditions: [{ field: 'description', operator: 'does not contain', values: ['rent'] }],
        }),
      );

      unwrap(services.dataTransfer.removeAll());

      expect(services.rules.get(id)).toMatchObject({
        enabled: true,
        result: 'No category',
        results: [],
        vacation_category_ids: [],
        periods: [],
        conditions: [],
      });
    });
  });
});
