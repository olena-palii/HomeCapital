import { z } from 'zod';
import { httpGet } from '../http';
import type { FetchedRate, RatesClient } from './client';

const FRANKFURTER_URL = 'https://api.frankfurter.dev/v2';
/** Cold full-range requests can take close to a minute while Frankfurter computes blended rates. */
const FETCH_TIMEOUT_MS = 120_000;

const responseSchema = z.array(
  z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    base: z.string(),
    quote: z.string(),
    rate: z.number().gt(0),
  }),
);

/** Blended daily rates from the Frankfurter API (no key required). */
export class FrankfurterClient implements RatesClient {
  async fetchRates(base: string, quotes: string[], from: string, to: string): Promise<FetchedRate[]> {
    const params = new URLSearchParams({ base, quotes: quotes.join(','), from, to });
    const body = await httpGet(`${FRANKFURTER_URL}/rates?${params.toString()}`, {
      timeoutMs: FETCH_TIMEOUT_MS,
      schema: responseSchema,
    });
    const requested = body.filter((r) => r.base === base && quotes.includes(r.quote) && r.date <= to);
    // When `from` has no rate, the endpoint also returns the last rate it knows before it: the latest one per pair is
    // kept, with its own date.
    const before = quotes.flatMap((quote) =>
      requested
        .filter((r) => r.quote === quote && r.date < from)
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .slice(-1),
    );
    return [...before, ...requested.filter((r) => r.date >= from)].map((r) => ({
      date: r.date,
      from: r.base,
      to: r.quote,
      rate: r.rate,
    }));
  }
}
