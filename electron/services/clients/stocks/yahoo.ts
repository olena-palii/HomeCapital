import { z } from 'zod';
import { ClientError } from '../errors';
import { httpGet } from '../http';
import { StockNotFound } from './client';
import type { FetchedClose, StockPricesClient } from './client';

const YAHOO_CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
const DAY_SECONDS = 86_400;
const FLOAT32_SIGNIFICANT_DIGITS = 7;
const CLOSE_DECIMALS = 6;

const responseSchema = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          meta: z.object({ currency: z.string(), exchangeTimezoneName: z.string() }),
          timestamp: z.array(z.number()).optional(),
          indicators: z.object({
            quote: z.array(z.object({ close: z.array(z.number().gt(0).nullable()).optional() })).length(1),
          }),
        }),
      )
      .length(1),
  }),
});

const HTTP_NOT_FOUND = 404;

export class YahooClient implements StockPricesClient {
  async fetchCloses(ticker: string, from: string, to: string): Promise<{ currency: string; closes: FetchedClose[] }> {
    const fromInEveryTimeZone = utcMidnightEpochSeconds(from) - DAY_SECONDS;
    const toInEveryTimeZone = utcMidnightEpochSeconds(to) + 2 * DAY_SECONDS;
    const params = new URLSearchParams({
      period1: String(fromInEveryTimeZone),
      period2: String(toInEveryTimeZone),
      interval: '1d',
    });
    const url = `${YAHOO_CHART_URL}/${encodeURIComponent(ticker)}?${params.toString()}`;
    const body = await httpGet(url, { schema: responseSchema }).catch((err: unknown) => {
      if (isUnknownTickerAnswer(err)) {
        throw new StockNotFound(ticker);
      }
      throw err;
    });
    const [result] = body.chart.result;
    const closes = result.indicators.quote[0].close ?? [];
    const exchangeDateOf = new Intl.DateTimeFormat('en-CA', { timeZone: result.meta.exchangeTimezoneName });
    const out: FetchedClose[] = [];
    for (const [i, timestamp] of (result.timestamp ?? []).entries()) {
      const close = closes[i];
      const date = exchangeDateOf.format(new Date(timestamp * 1000));
      if (close == null || date < from || date > to) continue;
      out.push({ date, close: Number(Number(close.toPrecision(FLOAT32_SIGNIFICANT_DIGITS)).toFixed(CLOSE_DECIMALS)) });
    }
    return { currency: result.meta.currency, closes: out };
  }
}

function isUnknownTickerAnswer(err: unknown): boolean {
  return (
    err instanceof ClientError && (err.kind === 'client' || err.kind === 'cooldown') && err.status === HTTP_NOT_FOUND
  );
}

function utcMidnightEpochSeconds(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / 1000;
}
