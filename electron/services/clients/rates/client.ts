type UnitsOfToPerOneFrom = number;

export type FetchedRate = { date: string; from: string; to: string; rate: UnitsOfToPerOneFrom };

export interface RatesClient {
  fetchRates(base: string, quotes: string[], fromInclusive: string, toInclusive: string): Promise<FetchedRate[]>;
}
