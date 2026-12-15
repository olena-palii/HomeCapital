/**
 * The size of the performance tests: by default they run on a light set of data, of about 10,000 transactions, and
 * with `PERF_HEAVY=1` (`npm run test:performance:heavy`) on the full one, with the limits measured on it.
 */
export const HEAVY = process.env.PERF_HEAVY === '1';

/** The value of the light run, or of the heavy one. */
export const scaled = <T>(light: T, heavy: T): T => (HEAVY ? heavy : light);

/** A count as a title of a test shows it, like 200,000. */
export const count = (n: number) => n.toLocaleString('en-US');
