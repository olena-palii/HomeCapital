/** How many times `fastest` runs a read. */
export const RUNS = 3;

/**
 * Runs a read `RUNS` times and gives what it answers and the milliseconds of its fastest run, so a moment of load on
 * the machine does not fail a limit of a few hundred milliseconds. Only for reads: a write would change its own data.
 * @param run - the read.
 */
export function fastest<T>(run: () => T): { answer: T; elapsed: number } {
  const runs = Array.from({ length: RUNS }, () => {
    const start = performance.now();
    const answer = run();
    return { answer, elapsed: performance.now() - start };
  });
  return { answer: runs[RUNS - 1].answer, elapsed: Math.min(...runs.map((each) => each.elapsed)) };
}
