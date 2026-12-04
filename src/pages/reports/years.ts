import type { YearPeriod, YearRange } from '@services';

/**
 * The ranges a report asks the backend for, from the header's year list.
 * @param year - the selected year.
 * @returns `period`: the period of `year` in the list (narrowed to the data, so the current year ends today), or its
 *   calendar year when the list has no such year; `range`: the first and last year of the list, `year` for both when
 *   the list is empty.
 */
export async function reportYears(
  year: number,
): Promise<{ period: YearPeriod; range: YearRange; latestPeriod: YearPeriod }> {
  const list = await window.api.years.list();
  const period = list.find((p) => p.year === year) ?? { year, from: `${year}-01-01`, to: `${year}-12-31` };
  const latestPeriod = list[list.length - 1] ?? period;
  return {
    period,
    range: { from: list[0]?.year ?? year, to: latestPeriod.year },
    latestPeriod,
  };
}

/**
 * The periods of the two compared years from the header's year list.
 * @param a - Year A (base).
 * @param b - Year B (compared).
 */
export async function comparisonYears(a: number, b: number): Promise<{ first: YearPeriod; second: YearPeriod }> {
  const list = await window.api.years.list();
  const find = (year: number): YearPeriod =>
    list.find((p) => p.year === year) ?? { year, from: `${year}-01-01`, to: `${year}-12-31` };
  return { first: find(a), second: find(b) };
}
