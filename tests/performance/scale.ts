export const HEAVY = process.env.PERF_HEAVY === '1';

export const scaled = <T>(light: T, heavy: T): T => (HEAVY ? heavy : light);

export const count = (n: number) => n.toLocaleString('en-US');
