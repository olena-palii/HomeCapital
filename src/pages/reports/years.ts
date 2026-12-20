import type { YearPeriod, YearRange } from '@services';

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

export async function comparisonYears(a: number, b: number): Promise<{ first: YearPeriod; second: YearPeriod }> {
  const list = await window.api.years.list();
  const find = (year: number): YearPeriod =>
    list.find((p) => p.year === year) ?? { year, from: `${year}-01-01`, to: `${year}-12-31` };
  return { first: find(a), second: find(b) };
}
