import { z } from 'zod';
import { ClientError } from '../errors';
import { httpGet } from '../http';
import { StockNotFound } from './client';
import type { FetchedClose, StockPricesClient } from './client';

const YAHOO_CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
const DAY_SECONDS = 86_400;
/** Yahoo stores prices as 32-bit floats (116.30000305175781); this many significant digits give back 116.3. */
const CLOSE_PRECISION = 7;
/** Decimals a close is stored with. */
const CLOSE_DECIMALS = 6;

const responseSchema = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          meta: z.object({ currency: z.string(), exchangeTimezoneName: z.string() }),
          // A range without trading has no timestamps and no closes.
          timestamp: z.array(z.number()).optional(),
          indicators: z.object({
            quote: z.array(z.object({ close: z.array(z.number().gt(0).nullable()).optional() })).length(1),
          }),
        }),
      )
      .length(1),
  }),
});

/** Daily closes from the Yahoo Finance chart endpoint (no key required). */
export class YahooClient implements StockPricesClient {
  async fetchCloses(ticker: string, from: string, to: string): Promise<{ currency: string; closes: FetchedClose[] }> {
    // Each timestamp is the start of a trading day; a day on each side catches every time zone, and the dates are
    // then read in the exchange's time zone.
    const params = new URLSearchParams({
      period1: String(seconds(from) - DAY_SECONDS),
      period2: String(seconds(to) + 2 * DAY_SECONDS),
      interval: '1d',
    });
    const url = `${YAHOO_CHART_URL}/${encodeURIComponent(ticker)}?${params.toString()}`;
    const body = await httpGet(url, { schema: responseSchema }).catch((err: unknown) => {
      // Yahoo answers an unknown ticker with 404 and `{ chart: { result: null, error: { code: 'Not Found' } } }`.
      if (err instanceof ClientError && err.kind === 'client' && err.message.startsWith(`HTTP 404 ${url}`)) {
        throw new StockNotFound(ticker);
      }
      throw err;
    });
    const [result] = body.chart.result;
    const closes = result.indicators.quote[0].close ?? [];
    const dateOf = new Intl.DateTimeFormat('en-CA', { timeZone: result.meta.exchangeTimezoneName });
    const out: FetchedClose[] = [];
    for (const [i, timestamp] of (result.timestamp ?? []).entries()) {
      const close = closes[i];
      const date = dateOf.format(new Date(timestamp * 1000));
      if (close == null || date < from || date > to) continue;
      out.push({ date, close: Number(Number(close.toPrecision(CLOSE_PRECISION)).toFixed(CLOSE_DECIMALS)) });
    }
    return { currency: result.meta.currency, closes: out };
  }
}

/**
 * Seconds since the epoch at the start of a day in UTC.
 * @param date - calendar date `YYYY-MM-DD`.
 * @returns Unix time in seconds.
 */
function seconds(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / 1000;
}
