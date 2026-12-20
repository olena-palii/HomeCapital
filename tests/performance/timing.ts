export const RUNS = 3;

export function fastest<T>(run: () => T): { answer: T; elapsed: number } {
  const runs = Array.from({ length: RUNS }, () => {
    const start = performance.now();
    const answer = run();
    return { answer, elapsed: performance.now() - start };
  });
  return { answer: runs[RUNS - 1].answer, elapsed: Math.min(...runs.map((each) => each.elapsed)) };
}
