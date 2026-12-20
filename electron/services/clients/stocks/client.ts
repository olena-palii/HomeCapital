export type FetchedClose = { date: string; close: number };

export class StockNotFound extends Error {
  constructor(readonly ticker: string) {
    super(`Stock not found: ${ticker}`);
    this.name = 'StockNotFound';
  }
}

export interface StockPricesClient {
  fetchCloses(
    ticker: string,
    fromInclusive: string,
    toInclusive: string,
  ): Promise<{ currency: string; closes: FetchedClose[] }>;
}
