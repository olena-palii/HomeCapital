import type { RateMatch, Repository } from '@db';

const SQLITE_SAFE_ID_LIST_SIZE = 500;

export type ConvertedRow = {
  id: number;
  source_id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  currency: string;
  amount: number | null;
  rate_match: RateMatch;
};

export type ConvertedInsert = Omit<ConvertedRow, 'id' | 'amount'> & Partial<Pick<ConvertedRow, 'id' | 'amount'>>;

export type ConvertibleRow = { id: number; date: string; original_amount: number; original_currency: string };

export type RateChange = { date: string; from: string; to: string };

export type StoredRate = { rate: number; match: Exclude<RateMatch, 'missing'> };

export interface RateLookup {
  rate(from: string, to: string, date: string): StoredRate | null;
}

export interface StoredRates {
  storedRates(readPerCurrencyPairOnce: boolean): RateLookup;
}

const BULK_LOOKUP_THRESHOLD = 50;

export class Converter {
  constructor(
    private readonly converted: Repository<ConvertedRow, ConvertedInsert>,
    private readonly source: Repository<ConvertibleRow, unknown>,
    private readonly rates: StoredRates,
    private readonly defaults: () => string[],
  ) {}

  refresh(sourceRowsAsJustWritten: ConvertibleRow[]): RateChange[] {
    const rows = sourceRowsAsJustWritten;
    const currencies = this.defaults();
    const rates = this.rates.storedRates(rows.length * currencies.length > BULK_LOOKUP_THRESHOLD);
    const ratesLacking: RateChange[] = [];
    for (let i = 0; i < rows.length; i += SQLITE_SAFE_ID_LIST_SIZE) {
      const part = rows.slice(i, i + SQLITE_SAFE_ID_LIST_SIZE);
      const converted = part.flatMap((row) => currencies.map((currency) => this.convert(rates, row, currency)));
      this.deleteConvertedInAnyCurrencyOf(part);
      this.writeWithoutUniqueKeyLookup(converted);
      for (const c of converted) {
        if (c.rate_match !== 'exact') ratesLacking.push({ date: c.date, from: c.original_currency, to: c.currency });
      }
    }
    return ratesLacking;
  }

  private deleteConvertedInAnyCurrencyOf(sourceRows: ConvertibleRow[]): void {
    this.converted.delete({ oneOf: [{ column: 'source_id', values: sourceRows.map((row) => row.id) }] });
  }

  private writeWithoutUniqueKeyLookup(rowsWithNothingLeftToConflict: ConvertedInsert[]): void {
    this.converted.replace(rowsWithNothingLeftToConflict);
  }

  onDefaultAdded(code: string): void {
    const keptFromAnEarlierTimeAsDefault = new Set(this.converted.find({ currency: code }).map((r) => r.source_id));
    const missing = this.source.find({}).filter((r) => !keptFromAnEarlierTimeAsDefault.has(r.id));
    const rates = this.rates.storedRates(missing.length > BULK_LOOKUP_THRESHOLD);
    this.converted.replace(missing.map((row) => this.convert(rates, row, code)));
  }

  onDefaultsChanged(): void {
    this.rewriteChangedFromStoredSourceCopy(this.withoutDirectRate());
  }

  onRatesChanged(changes: RateChange[]): void {
    if (changes.length === 0) return;
    const stored = new Set(
      this.converted.distinct(['original_currency', 'currency']).map((r) => `${r.original_currency}:${r.currency}`),
    );
    const datesByPair = new Map<string, Set<string>>();
    for (const { date, from, to } of changes) {
      const eitherDirection = [
        [from, to],
        [to, from],
      ];
      for (const [a, b] of eitherDirection) {
        const key = `${a}:${b}`;
        if (!stored.has(key)) continue;
        datesByPair.set(key, (datesByPair.get(key) ?? new Set()).add(date));
      }
    }
    const rows = new Map<number, ConvertedRow>();
    for (const [key, dates] of datesByPair) {
      const [from, to] = key.split(':');
      for (const row of this.onChangedDatesOrNearest(from, to, [...dates])) rows.set(row.id, row);
    }
    const crossOrMissingMayStepThroughAnyPair = this.withoutDirectRate();
    for (const row of crossOrMissingMayStepThroughAnyPair) rows.set(row.id, row);
    this.rewriteChangedFromStoredSourceCopy([...rows.values()]);
  }

  private withoutDirectRate(): ConvertedRow[] {
    return [...this.converted.find({ rate_match: 'cross' }), ...this.converted.find({ rate_match: 'missing' })];
  }

  private onChangedDatesOrNearest(
    originalCurrency: string,
    convertedCurrency: string,
    dates: string[],
  ): ConvertedRow[] {
    const pair = { original_currency: originalCurrency, currency: convertedCurrency };
    const rows = [...this.converted.find({ ...pair, rate_match: 'nearest' })];
    for (let i = 0; i < dates.length; i += SQLITE_SAFE_ID_LIST_SIZE) {
      rows.push(
        ...this.converted.export({
          selection: {
            filter: { ...pair, rate_match: 'exact' },
            oneOf: [{ column: 'date', values: dates.slice(i, i + SQLITE_SAFE_ID_LIST_SIZE) }],
          },
          sort: [],
        }),
      );
    }
    return rows;
  }

  private rewriteChangedFromStoredSourceCopy(rows: ConvertedRow[]): void {
    const rates = this.rates.storedRates(rows.length > BULK_LOOKUP_THRESHOLD);
    const changed = rows
      .map((row) => ({ before: row, after: this.convert(rates, { ...row, id: row.source_id }, row.currency) }))
      .filter(({ before, after }) => before.amount !== after.amount || before.rate_match !== after.rate_match);
    this.converted.replace(changed.map((c) => c.after));
  }

  private convert(rates: RateLookup, row: ConvertibleRow, currency: string): ConvertedInsert {
    const found = rates.rate(row.original_currency, currency, row.date);
    return {
      source_id: row.id,
      date: row.date,
      original_amount: row.original_amount,
      original_currency: row.original_currency,
      currency,
      amount: found ? row.original_amount * found.rate : null,
      rate_match: found ? found.match : 'missing',
    };
  }
}
