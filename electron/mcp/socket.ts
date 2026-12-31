import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { createHash } from 'node:crypto';
import type { ToolAnswer } from './catalog';

export type ToolHandler = (name: string, args: unknown) => Promise<ToolAnswer>;

export type SocketRequest = { id: number; name: string; args: unknown };

export type SocketResponse = { id: number; answer: ToolAnswer };

const LONGEST_UNIX_SOCKET_PATH = 103;

const shortHash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12);

export function socketPathFor(
  userData: string,
  platform: string = process.platform,
  tmp: string = os.tmpdir(),
): string {
  if (platform === 'win32') return `\\\\.\\pipe\\home-capital-${shortHash(userData)}`;
  const inDataFolder = path.join(userData, 'mcp.sock');
  if (Buffer.byteLength(inDataFolder) <= LONGEST_UNIX_SOCKET_PATH) return inDataFolder;
  return path.join(tmp, `home-capital-${shortHash(userData)}.sock`);
}

export function readLines(onLine: (line: string) => void): (chunk: Buffer | string) => void {
  let buffered = '';
  const decoder = new StringDecoder('utf8');
  return (chunk) => {
    buffered += decoder.write(chunk);
    let end = buffered.indexOf('\n');
    while (end >= 0) {
      const line = buffered.slice(0, end).trim();
      buffered = buffered.slice(end + 1);
      if (line !== '') onLine(line);
      end = buffered.indexOf('\n');
    }
  };
}

export class McpSocket {
  private constructor(
    private readonly server: net.Server,
    private readonly sockets: Set<net.Socket>,
  ) {}

  static listen(socketPath: string, handle: ToolHandler): Promise<McpSocket> {
    if (!socketPath.startsWith('\\\\') && fs.existsSync(socketPath)) fs.rmSync(socketPath);
    const sockets = new Set<net.Socket>();
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      socket.on('error', () => socket.destroy());
      socket.on(
        'data',
        readLines((line) => {
          let request: SocketRequest;
          try {
            request = JSON.parse(line) as SocketRequest;
          } catch {
            return;
          }
          void handle(request.name, request.args)
            .catch((err: unknown): ToolAnswer => ({
              ok: false,
              message: err instanceof Error ? err.message : String(err),
            }))
            .then((answer) => {
              if (!socket.destroyed)
                socket.write(`${JSON.stringify({ id: request.id, answer } satisfies SocketResponse)}\n`);
            });
        }),
      );
    });
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(socketPath, () => {
        server.off('error', reject);
        server.on('error', () => {});
        if (!socketPath.startsWith('\\\\')) fs.chmodSync(socketPath, 0o600);
        resolve(new McpSocket(server, sockets));
      });
    });
  }

  close(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}
