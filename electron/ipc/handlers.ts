import type { IpcMainInvokeEvent } from 'electron';
import type { Services } from '@services';
import { log } from '@logger';
import { methods } from './contract';
import type { BackupChannels, DemoChannels, MethodName, ServiceName } from './contract';

/** `ipcMain.handle`, or a fake of it in tests. */
export type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown) => void;

/**
 * Registers one handler per method in `methods`, on the channel `service:method`.
 * Logs every call as a user action, once, here; services never log calls.
 * @param handle - registers a handler for a channel.
 * @param services - services the handlers call.
 * @param isTrusted - whether a call comes from the app's own page.
 * @param backups - the channels of the scheduled backups, which are not a service.
 * @param demo - the channels of the demo database, which is not a service.
 * @returns the channels registered, so they can be removed before handlers of other services are registered.
 */
export function registerHandlers(
  handle: Handle,
  services: Services,
  isTrusted: (event: IpcMainInvokeEvent) => boolean,
  backups: BackupChannels,
  demo: DemoChannels,
): string[] {
  const reachable = { ...services, backups, demo };
  const channels: string[] = [];
  for (const [name, names] of Object.entries(methods) as [ServiceName, readonly string[]][]) {
    const service = reachable[name] as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const method of names) {
      const channel = `${name}:${method}`;
      channels.push(channel);
      handle(channel, async (event, ...args) => {
        if (!isTrusted(event)) throw new Error('Untrusted IPC sender');
        try {
          const result = await service[method](...args);
          if (isLogged(method)) log.info(`${channel} args=${summarizeArgs(method, args)} -> ${summarize(result)}`);
          return result;
        } catch (err) {
          log.error(`${channel} failed args=${summarizeArgs(method, args)}`, err);
          throw err;
        }
      });
    }
  }
  return channels;
}

/** Methods excluded from the call log: reads the renderer makes on its own, not user actions. Errors are still logged. */
const silentMethods = new Set<string>([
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

/**
 * @param method - called method.
 * @returns whether a successful call of the method goes to the call log.
 */
function isLogged(method: string): boolean {
  return !silentMethods.has(method);
}

/**
 * Short form of a call's arguments for the log, so an imported file or a long id list never floods it.
 * @param method - called method.
 * @param args - the call's arguments.
 * @returns for `importStatement` and `statementDates`, and the one step of `statementAmounts`, the name, the row count, and the header of each step, and the options with the row count of `file_rows`; for `importFile`, the length of the text and the options; for `saveCsv`, the file name and the row count,
 * never the cells; for `savePng`, the file name and the length of the image data, never the image; for a batch call on an id list, the number of ids (and the patch); otherwise the arguments as JSON.
 */
function summarizeArgs(method: string, args: unknown[]): string {
  const [first, second] = args;
  if (method === 'statementAmounts') return summarizeArgs('statementDates', [first ? [first] : [], second]);
  if (method === 'importStatement' || method === 'statementDates') {
    // The steps of a statement: their names, the number of their rows, and their headers, never a cell of a row.
    const steps = ((first ?? []) as { name: string; rows: string[][] }[]).map(
      ({ name, rows: [header = [], ...rows] }) => ({
        name,
        rows: rows.length,
        header,
      }),
    );
    // The rows of the file go by their number, never a cell.
    const options = { ...((second ?? {}) as Record<string, unknown>) };
    if (Array.isArray(options.file_rows)) options.file_rows = Math.max(0, options.file_rows.length - 1);
    return `steps=${JSON.stringify(steps)} options=${JSON.stringify(options)}`;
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

/**
 * Short form of a call's result for the log. The value is the `data` of a successful `Result`, or the result itself.
 * @param result - what the service returned.
 * @returns `none` for no answer; the issues of a failed `Result` or `Status`; `rows=N` for an array; `id=N` for a row; otherwise the
 * value's top-level numbers and array lengths as `key=value`, or `ok` when it has none.
 */
function summarize(result: unknown): string {
  // A service may answer nothing: the approval of a transaction without one.
  if (result === null || result === undefined) return 'none';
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

/**
 * @param value - a result's data.
 * @returns whether it is a stored row, which has a numeric `id`.
 */
function isRow(value: unknown): value is { id: number } {
  return typeof value === 'object' && value !== null && typeof (value as { id?: unknown }).id === 'number';
}
