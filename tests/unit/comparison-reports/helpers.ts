import { capitalSetup, unwrap } from '../capital-reports/helpers';

export { unwrap };

/** The whole calendar years 2024 and 2025 in EUR: the two periods most comparison tests ask for. */
export const YEARS = {
  currency: 'EUR',
  first: { from: '2024-01-01', to: '2024-12-31' },
  second: { from: '2025-01-01', to: '2025-12-31' },
};

/**
 * The services of `capitalSetup` with the comparison reports and a commission. Every record is in EUR on 2025-06-10
 * unless told otherwise.
 */
export function comparisonSetup() {
  const setup = capitalSetup();
  const { services } = setup;
  /** A commission paid, not linked. */
  const commission = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.commissions.create({ date: '2025-06-10', original_currency: 'EUR', original_amount, ...input }));
  return { ...setup, comparisons: services.comparisonReports, commission };
}
