import { describe, expect, it, vi } from 'vitest';
import { rulesSetup, unwrap } from './helpers';

describe('rules reasons', () => {
  it('a change of the periods of Vacations alone still writes the row of the rule, so updated_at carries the time of the change', () => {
    const { services } = rulesSetup();
    const vacations = services.rules.builtIn('vacation');
    const changedAt = new Date('2027-03-01T10:00:00Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(changedAt);
      unwrap(services.rules.update(vacations.id, { periods: [{ date_from: '2027-07-01', date_to: '2027-07-14' }] }));
    } finally {
      vi.useRealTimers();
    }

    expect(services.rules.builtIn('vacation').updated_at).toBe(changedAt.getTime() / 1000);
  });

  it('a rules file leaves out an institution deleted after the rule was saved: a file never names one by id', () => {
    const { services, mono, privat, addRule } = rulesSetup();
    addRule({ conditions: [{ field: 'institution', operator: 'is one of', values: [mono.id, privat.id] }] });

    unwrap(services.institutions.delete(privat.id));

    const [rule] = (JSON.parse(services.rules.toFile()) as { name: string; conditions: unknown[] }[]).filter(
      (each) => each.name === 'Silpo groceries',
    );
    expect(rule.conditions).toEqual([{ field: 'institution', operator: 'is one of', values: ['Monobank'] }]);
  });

  it('a built-in rule of a file replaces the stored one also through importNew, which never asks: a built-in rule is always stored', () => {
    const { services } = rulesSetup();
    const refund = services.rules.builtIn('refund');
    const file = JSON.stringify([{ name: refund.name, kind: 'refund', enabled: !refund.enabled, conditions: [] }]);

    expect(unwrap(services.rules.importNew(file))).toMatchObject({ replaced: 1, existing: [] });
    expect(services.rules.builtIn('refund').enabled).toBe(!refund.enabled);
  });
});
