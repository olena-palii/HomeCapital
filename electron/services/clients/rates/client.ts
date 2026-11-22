/** One daily rate as returned by an online source: units of `to` per 1 `from`. */
export type FetchedRate = { date: string; from: string; to: string; rate: number };

/** Contract every online rates source implements. */
export interface RatesClient {
  /**
   * Daily rates for `base` against each quote, dated within `[from, to]` inclusive. When `from` has no rate, a pair
   * may also get one row dated before `from`: the last rate the source knows before it.
   * @throws ClientError on any failure.
   * @example
   * // USD against UAH and EUR for two days
   * await client.fetchRates('USD', ['UAH', 'EUR'], '2026-03-09', '2026-03-10');
   * // [
   * //   { date: '2026-03-09', from: 'USD', to: 'UAH', rate: 41.42 },
   * //   { date: '2026-03-09', from: 'USD', to: 'EUR', rate: 0.9213 },
   * //   { date: '2026-03-10', from: 'USD', to: 'UAH', rate: 41.5 },
   * //   { date: '2026-03-10', from: 'USD', to: 'EUR', rate: 0.9198 },
   * // ]
   */
  fetchRates(base: string, quotes: string[], from: string, to: string): Promise<FetchedRate[]>;
}
