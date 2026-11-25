/** The close of one day as returned by an online source. */
export type FetchedClose = { date: string; close: number };

/** The source does not know the ticker. */
export class StockNotFound extends Error {
  constructor(readonly ticker: string) {
    super(`Stock not found: ${ticker}`);
    this.name = 'StockNotFound';
  }
}

/** Contract every online source of stock prices implements. */
export interface StockPricesClient {
  /**
   * Daily closes of a stock dated within `[from, to]` inclusive, in the currency the stock is traded in; days
   * without trading have no close.
   * @throws StockNotFound when the source does not know the ticker; ClientError on any other failure.
   * @example
   * await client.fetchCloses('VT', '2026-03-09', '2026-03-10');
   * // { currency: 'USD', closes: [{ date: '2026-03-09', close: 116.3 }, { date: '2026-03-10', close: 117.02 }] }
   */
  fetchCloses(ticker: string, from: string, to: string): Promise<{ currency: string; closes: FetchedClose[] }>;
}
