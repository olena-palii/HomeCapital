import { spawn } from 'node:child_process';

export type Result = { code: number; stdout: string; stderr: string; output: BothStreamsAsTheyCame };

type BothStreamsAsTheyCame = string;

export type ExecOptions = { cwd?: string; input?: string; env?: Record<string, string> };

export type Exec = (command: string, args: string[], options?: ExecOptions) => Promise<Result>;

type TopFolderOfTheCheckout = string;

export type Context = {
  root: TopFolderOfTheCheckout;
  exec: Exec;
  log: (line: string) => void;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
};

export class Stop extends Error {}

export const reasonOf = ({ code, output }: Pick<Result, 'code' | 'output'>): string =>
  output.trim() || `it ended with code ${code} and no message.`;

export function failureOf(ranIn: string, program: string, args: string[], result: Result): Error {
  const saidNothing = !result.output.trim();
  const look = saidNothing ? ` To look into it, run in ${ranIn}:\n  ${[program, ...args].join(' ')}` : '';
  const name = args.slice(0, program === 'gh' ? 3 : 1).join(' ');
  return new Error(`${program} ${name} failed: ${reasonOf(result)}${look}`);
}

export function execIn(defaultFolder: string, envOnTopOfThisProcess: Record<string, string> = {}): Exec {
  return (command, args, options = {}) =>
    new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        cwd: options.cwd ?? defaultFolder,
        env: { ...process.env, ...envOnTopOfThisProcess, ...options.env },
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
        const ignoreInputUnreadBeforeExitSinceTheCodeDecides = () => {};
        child.stdin!.on('error', ignoreInputUnreadBeforeExitSinceTheCodeDecides);
        child.stdin!.end(options.input);
      }
    });
}
