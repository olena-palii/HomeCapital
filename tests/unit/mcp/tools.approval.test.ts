import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Services } from '@services';
import { McpSettings } from '../../../electron/mcp/settings';
import type { McpAccess } from '../../../electron/mcp/settings';
import { McpTools } from '../../../electron/mcp/tools';
import { SettingsFile } from '../../../electron/settings-file';
import { NOW } from '../rates/helpers';
import { MARCH, approvalsSetup, bankSetup, reviewsSetup, unwrap } from '../approvals/helpers';
import { dataOf, messageOf } from './helpers';

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

function toolsOn(services: Services, access: Partial<McpAccess> = { tables: 'read' }) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-approval-')), 'settings.json');
  const settings = new McpSettings(new SettingsFile(file, 'mcp'));
  settings.update(access);
  return new McpTools({
    services: () => services,
    db: () => {
      throw new Error('no copy');
    },
    settings,
    demoOpen: () => false,
    version: '1.4.0',
    now: () => NOW,
    onWritten: () => {},
  });
}

type Approval = {
  action: string;
  by: string;
  at: string;
  rules: { id: number; name: string }[];
  previous_category: string | null;
  record: { table: string; id: number; label: string; original_amount: number; description: string | null } | null;
  edited_after: boolean;
};

type Answer = { transaction_id: number; status: string; approvals?: Approval[]; note?: string };

const call = (services: Services, id: number, access?: Partial<McpAccess>) =>
  dataOf(toolsOn(services, access).call('get_transaction_approval', { transaction_id: id })) as Promise<Answer>;

describe('McpTools: get_transaction_approval', () => {
  it('an approved transaction gives the records made, by whom, when, and by which rules', async () => {
    const setup = approvalsSetup();
    setup.spend('SILPO');
    const rule = setup.ruleFor('SILPO');
    setup.approve('SILPO');
    const [record] = setup.records('SILPO');

    expect(await call(setup.services, setup.tx('SILPO'))).toEqual({
      transaction_id: setup.tx('SILPO'),
      status: 'approved',
      approvals: [
        {
          action: 'made',
          by: 'manual',
          at: new Date((setup.services.approvals.of(setup.tx('SILPO'))?.approved_at ?? 0) * 1000).toISOString(),
          rules: [{ id: rule.id, name: 'Rule SILPO' }],
          previous_category: null,
          record: {
            table: 'expenses',
            id: record.id,
            label: record.label,
            original_amount: record.original_amount,
            description: record.description,
          },
          edited_after: false,
        },
      ],
    });
  });

  it('a record edited after its approval is edited_after', async () => {
    const setup = approvalsSetup();
    setup.spend('SILPO');
    setup.ruleFor('SILPO');
    setup.approve('SILPO');
    vi.setSystemTime(Date.now() + 60_000);
    unwrap(setup.services.expenses.update(setup.records('SILPO')[0].id, { description: 'Picnic' }));

    const [approval] = (await call(setup.services, setup.tx('SILPO'))).approvals ?? [];

    expect(approval).toMatchObject({ action: 'made', edited_after: true });
  });

  it('an ignored transaction gives its ignore with no record', async () => {
    const setup = approvalsSetup();
    setup.spend('FEE');
    setup.ruleFor('FEE', { results: [{ action: 'ignore' }] });
    setup.approve('FEE');

    expect(await call(setup.services, setup.tx('FEE'))).toMatchObject({
      status: 'ignored',
      approvals: [{ action: 'made', by: 'manual', rules: [{ name: 'Rule FEE' }], record: null }],
    });
  });

  it('an answer of a review of the bank is replaced, and Keep as is is kept', async () => {
    const setup = bankSetup();
    setup.approved({ id: 'T1', description: 'SILPO' }, { id: 'T2', description: 'SILPO' });
    setup.bank({ id: 'T1', description: 'UBER' }, { id: 'T2', description: 'UBER' });
    setup.answer('T1', 'Expense · Transport');
    setup.answer('T2', 'Expense · Groceries');

    const actions = async (id: string) =>
      ((await call(setup.services, setup.txOf(id))).approvals ?? []).map((each) => each.action);

    expect(await actions('T1')).toContain('replaced');
    expect(await actions('T2')).toEqual(['made', 'kept']);
  });

  it('an answer that changes the category names the category of before', async () => {
    const setup = reviewsSetup();
    setup.approved('SILPO');
    setup.save({ periods: [MARCH] });
    setup.later();
    setup.answer('SILPO', 'Expense · Vacation');

    const approvals = (await call(setup.services, setup.tx('SILPO'))).approvals ?? [];

    expect(approvals.find((each) => each.action === 'category')).toMatchObject({ previous_category: 'Groceries' });
  });

  it('hides the values of an expense while Expenses & Incomes is off', async () => {
    const setup = reviewsSetup();
    setup.approved('SILPO');
    setup.save({ periods: [MARCH] });
    setup.later();
    setup.answer('SILPO', 'Expense · Vacation');

    const { approvals } = await call(setup.services, setup.tx('SILPO'), { tables: 'read', records: 'off' });

    expect(approvals).toHaveLength(2);
    for (const approval of approvals ?? []) {
      expect(approval.record).toEqual({
        table: 'expenses',
        id: setup.expenseOf('SILPO').id,
        note: 'Turned off in HomeCapital: Settings > Claude MCP > Expenses & Incomes needs Read. Ask the user to allow it there.',
      });
      expect(approval).not.toHaveProperty('previous_category');
    }
  });

  it('a pending transaction says so and points to its proposal', async () => {
    const setup = approvalsSetup();
    setup.spend('SILPO');

    expect(await call(setup.services, setup.tx('SILPO'))).toEqual({
      transaction_id: setup.tx('SILPO'),
      status: 'pending',
      note: 'Not approved. Proposal: proposal_* columns of read_table transactions.',
    });
  });

  it('an unknown transaction fails, and the tool needs Read of Other Data Tables', async () => {
    const setup = approvalsSetup();
    setup.spend('SILPO');

    expect(await messageOf(toolsOn(setup.services).call('get_transaction_approval', { transaction_id: 999 }))).toMatch(
      /999/,
    );
    expect(
      await messageOf(
        toolsOn(setup.services, { tables: 'off' }).call('get_transaction_approval', {
          transaction_id: setup.tx('SILPO'),
        }),
      ),
    ).toMatch(/Other Data Tables needs Read/);
  });
});
