import { capitalSetup, unwrap } from '../capital-reports/helpers';

export { unwrap };

export const YEARS = {
  currency: 'EUR',
  first: { from: '2024-01-01', to: '2024-12-31' },
  second: { from: '2025-01-01', to: '2025-12-31' },
};

export function comparisonSetup() {
  const setup = capitalSetup();
  const { services } = setup;
  const commission = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.commissions.create({ date: '2025-06-10', original_currency: 'EUR', original_amount, ...input }));
  return { ...setup, comparisons: services.comparisonReports, commission };
}
