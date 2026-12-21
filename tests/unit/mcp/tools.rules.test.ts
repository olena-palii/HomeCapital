import { describe, expect, it } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank } from '../statement-formats/helpers';
import { dataOf, ignoreFileRule, messageOf, setupTools } from './helpers';

function withTransactions(access: Parameters<typeof setupTools>[0] = {}) {
  const setup = setupTools(access);
  const { services } = setup;
  const north = addBank(services, 'Northbank');
  const current = addAccount(services, {
    institution_id: north.id,
    name: 'Current',
    account_number: '26201111',
    currency: 'EUR',
  });
  unwrap(
    services.transactions.importStatement(
      [
        {
          name: 'Cards',
          rows: [
            ['Date', 'Amount'],
            ['2026-03-05', '0'],
            ['2026-03-06', '-12'],
          ],
          columns: { Date: 'date', Amount: 'original_amount' },
        },
      ],
      { institution_id: north.id, account_id: current.id, file_name: 'statement.csv' },
    ),
  );
  return setup;
}

type Preview = {
  rules: { name: string; now: { pending: number } | null; after: { pending: number } | null }[];
};

describe('McpTools: preview_classification', () => {
  it('answers per rule what it proposes now and after the file, and writes nothing', async () => {
    const { tools, services } = withTransactions();
    unwrap(services.rules.importFile(JSON.stringify([ignoreFileRule('Old')]), { replace: true }));
    const before = services.rules.toFile();

    const preview = (await dataOf(
      tools.call('preview_classification', { rules_json: JSON.stringify([ignoreFileRule('Zero amounts')]) }),
    )) as Preview;

    const old = preview.rules.find((rule) => rule.name === 'Old');
    const zero = preview.rules.find((rule) => rule.name === 'Zero amounts');
    expect([old?.now?.pending, old?.after]).toEqual([1, null]);
    expect([zero?.now, zero?.after?.pending]).toEqual([null, 1]);
    expect(services.rules.toFile()).toBe(before);
  });

  it('a broken file answers its error', async () => {
    expect(await messageOf(withTransactions().tools.call('preview_classification', { rules_json: '[1' }))).toBe(
      'The file is not a file of rules',
    );
  });

  it('needs Read of Classification Rules and of Other Data Tables', async () => {
    expect(
      await messageOf(setupTools({ tables: 'off' }).tools.call('preview_classification', { rules_json: '[]' })),
    ).toMatch(/Other Data Tables needs Read/);
  });
});
