import type { Services } from '../transactions/helpers';

export type CoveredAccount = { account_id: number; period_from: string; period_to: string };

export function coveredAccounts(services: Services, importId: number): CoveredAccount[] {
  return (services.statementImports.get(importId)?.statements ?? []).map(({ account_id, period_from, period_to }) => ({
    account_id,
    period_from,
    period_to,
  }));
}

export function updatePeriod(services: Services, statementId: number, period: { from: string; to: string }) {
  const statement = services.statements.get(statementId)!;
  return services.statementImports.updateCoverage(
    statement.import_id,
    coveredAccounts(services, statement.import_id).map((account) =>
      account.account_id === statement.account_id
        ? { ...account, period_from: period.from, period_to: period.to }
        : account,
    ),
  );
}
