import { spawn } from 'node:child_process';

/** What a command gave back. `output` is both streams as they came. */
export type Result = { code: number; stdout: string; stderr: string; output: string };

export type ExecOptions = { cwd?: string; input?: string; env?: Record<string, string> };

/** Runs a program and waits for it; a code other than 0 is a result, not an error. */
export type Exec = (command: string, args: string[], options?: ExecOptions) => Promise<Result>;

/** Everything the release commands reach outside themselves with, so a test can stand in for GitHub and the checks. */
export type Context = {
  /** The top folder of the checkout the command runs in. */
  root: string;
  exec: Exec;
  log: (line: string) => void;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
};

/** A reason to stop that the person who ran the command has to know. */
export class Stop extends Error {}

/** Why a program failed: what it printed, or the code it ended with when it printed nothing. */
export const reasonOf = ({ code, output }: Pick<Result, 'code' | 'output'>): string =>
  output.trim() || `it ended with code ${code} and no message.`;

/**
 * The error of a program that failed. One that said nothing is named with everything needed to run it again.
 * @param root - the folder it ran in.
 */
export function failureOf(root: string, program: string, args: string[], result: Result): Error {
  const look = result.output.trim() ? '' : ` To look into it, run in ${root}:\n  ${[program, ...args].join(' ')}`;
  const name = args.slice(0, program === 'gh' ? 3 : 1).join(' ');
  return new Error(`${program} ${name} failed: ${reasonOf(result)}${look}`);
}

/**
 * Runs programs in a folder.
 * @param root - the folder they run in unless a call gives another.
 * @param env - variables on top of those of this process.
 */
export function execIn(root: string, env: Record<string, string> = {}): Exec {
  return (command, args, options = {}) =>
    new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        cwd: options.cwd ?? root,
        env: { ...process.env, ...env, ...options.env },
        stdio: [options.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      });
      const chunks = { stdout: [] as Buffer[], stderr: [] as Buffer[], output: [] as Buffer[] };
      for (const stream of ['stdout', 'stderr'] as const) {
        child[stream]!.on('data', (chunk: Buffer) => {
          chunks[stream].push(chunk);
          chunks.output.push(chunk);
        });
      }
      child.on('error', reject);
      child.on('close', (code) => {
        const text = (parts: Buffer[]) => Buffer.concat(parts).toString('utf-8');
        resolve({
          code: code ?? 1,
          stdout: text(chunks.stdout),
          stderr: text(chunks.stderr),
          output: text(chunks.output),
        });
      });
      if (options.input !== undefined) {
        // A program may end without reading all of its input; its code says whether that was a failure.
        child.stdin!.on('error', () => {});
        child.stdin!.end(options.input);
      }
    });
}
