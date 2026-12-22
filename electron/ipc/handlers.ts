import type { IpcMainInvokeEvent } from 'electron';
import type { Services } from '@services';
import { log } from '@logger';
import { methods } from './contract';
import type { BackupChannels, DemoChannels, McpChannels, MethodName, ServiceName, UpdateChannels } from './contract';

export type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown) => void;

export function registerHandlers(
  handle: Handle,
  services: Services,
  isFromAppPage: (event: IpcMainInvokeEvent) => boolean,
  backups: BackupChannels,
  demo: DemoChannels,
  updates: UpdateChannels,
  mcp: McpChannels,
): string[] {
  const reachable = { ...services, backups, demo, updates, mcp };
  const channels: string[] = [];
  for (const [name, names] of Object.entries(methods) as [ServiceName, readonly string[]][]) {
    const service = reachable[name] as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const method of names) {
      const channel = `${name}:${method}`;
      channels.push(channel);
      handle(channel, async (event, ...args) => {
        if (!isFromAppPage(event)) throw new Error('Untrusted IPC sender');
        try {
          const result = await service[method](...args);
          if (isUserAction(method) && !readsOfOneChannelOnly.has(channel))
            log.info(`${channel} args=${summarizeArgsOf(channel, method, args)} -> ${summarize(result)}`);
          return result;
        } catch (err) {
          log.error(`${channel} failed args=${summarizeArgsOf(channel, method, args)}`, err);
          throw err;
        }
      });
    }
  }
  return channels;
}

const readsTheRendererMakesOnItsOwn = new Set<string>([
  'list',
  'describe',
  'defaultCodes',
  'syncStatus',
  'summary',
  'monthlySummary',
  'history',
  'comparison',
  'statementDates',
  'statementAmounts',
] satisfies MethodName[]);

const readsOfOneChannelOnly = new Set([
  'bankConnections:state',
  'bankConnections:accounts',
  'bankConnections:importFrom',
]);

const channelsWhoseSecondArgumentIsASecret = new Set(['bankConnections:check', 'bankConnections:changeToken']);

function summarizeArgsOf(channel: string, method: string, args: unknown[]): string {
  if (channelsWhoseSecondArgumentIsASecret.has(channel)) return `${JSON.stringify(args[0])} token=<given>`;
  return summarizeArgsWithoutCellsOrImageData(method, args);
}

function isUserAction(method: string): boolean {
  return !readsTheRendererMakesOnItsOwn.has(method);
}

function summarizeArgsWithoutCellsOrImageData(method: string, args: unknown[]): string {
  const [first, second] = args;
  if (method === 'statementAmounts')
    return summarizeArgsWithoutCellsOrImageData('statementDates', [first ? [first] : [], second]);
  if (method === 'importStatement' || method === 'statementDates') {
    const namesRowCountsAndHeadersOfSteps = ((first ?? []) as { name: string; rows: string[][] }[]).map(
      ({ name, rows: [header = [], ...rows] }) => ({
        name,
        rows: rows.length,
        header,
      }),
    );
    const options = { ...((second ?? {}) as Record<string, unknown>) };
    if (Array.isArray(options.file_rows)) options.file_rows = Math.max(0, options.file_rows.length - 1);
    return `steps=${JSON.stringify(namesRowCountsAndHeadersOfSteps)} options=${JSON.stringify(options)}`;
  }
  if (method === 'importFile')
    return `chars=${typeof first === 'string' ? first.length : 0} options=${JSON.stringify(second ?? {})}`;
  if (method === 'saveCsv')
    return `name=${JSON.stringify(first)} rows=${Math.max(0, ((second ?? []) as unknown[]).length - 1)}`;
  if (method === 'savePng')
    return `name=${JSON.stringify(first)} chars=${typeof second === 'string' ? second.length : 0}`;
  if (method === 'batchDelete' && Array.isArray(first)) return `ids=${first.length}`;
  if (method === 'batchUpdate' && Array.isArray(first)) return `ids=${first.length} patch=${JSON.stringify(second)}`;
  return JSON.stringify(args);
}

function summarize(result: unknown): string {
  const serviceAnsweredNothing = result === null || result === undefined;
  if (serviceAnsweredNothing) return 'none';
  const outcome = result as { ok?: boolean; issues?: { message: string }[]; data?: unknown };
  if (outcome.ok === false) return `issues=${(outcome.issues ?? []).map((i) => i.message).join('; ')}`;
  const value = outcome.ok === true ? outcome.data : result;
  if (Array.isArray(value)) return `rows=${value.length}`;
  if (isRow(value)) return `id=${value.id}`;
  const counts = Object.entries(value ?? {})
    .filter(([, v]) => typeof v === 'number' || Array.isArray(v))
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.length : v}`);
  return counts.length > 0 ? counts.join(' ') : 'ok';
}

function isRow(value: unknown): value is { id: number } {
  return typeof value === 'object' && value !== null && typeof (value as { id?: unknown }).id === 'number';
}
