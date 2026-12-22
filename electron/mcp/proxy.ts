import net from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { CATALOG, INSTRUCTIONS, NOT_OPEN, SERVER_NAME, inputOf } from './catalog';
import type { ToolAnswer, ToolName } from './catalog';
import { readLines } from './socket';
import type { SocketResponse } from './socket';

class AppConnection {
  private socket: net.Socket | null = null;
  private connecting: Promise<net.Socket | null> | null = null;
  private nextId = 1;
  private readonly pending = new Map<net.Socket, Map<number, (answer: ToolAnswer) => void>>();

  constructor(private readonly socketPath: string) {}

  async call(name: string, args: unknown): Promise<ToolAnswer> {
    const socket = await this.connected();
    if (!socket) return { ok: false, message: NOT_OPEN };
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.get(socket)?.set(id, resolve);
      socket.write(`${JSON.stringify({ id, name, args })}\n`);
    });
  }

  close(): void {
    this.socket?.destroy();
  }

  private connected(): Promise<net.Socket | null> {
    if (this.socket && !this.socket.destroyed) return Promise.resolve(this.socket);
    this.connecting ??= this.connect().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private connect(): Promise<net.Socket | null> {
    return new Promise((resolve) => {
      const socket = net.connect(this.socketPath);
      const calls = new Map<number, (answer: ToolAnswer) => void>();
      this.pending.set(socket, calls);
      socket.once('connect', () => {
        this.socket = socket;
        resolve(socket);
      });
      socket.on(
        'data',
        readLines((line) => {
          let response: SocketResponse;
          try {
            response = JSON.parse(line) as SocketResponse;
          } catch {
            return;
          }
          calls.get(response.id)?.(response.answer);
          calls.delete(response.id);
        }),
      );
      socket.on('error', () => {
        socket.destroy();
        resolve(null);
      });
      socket.on('close', () => {
        if (this.socket === socket) this.socket = null;
        for (const answer of calls.values()) answer({ ok: false, message: NOT_OPEN });
        this.pending.delete(socket);
      });
    });
  }
}

export type Proxy = { close(): Promise<void> };

export async function startProxy(socketPath: string, transport: Transport, version: string): Promise<Proxy> {
  const app = new AppConnection(socketPath);
  const server = new McpServer({ name: SERVER_NAME, version }, { instructions: INSTRUCTIONS });
  for (const [name, tool] of Object.entries(CATALOG) as [ToolName, (typeof CATALOG)[ToolName]][]) {
    server.registerTool(
      name,
      { title: tool.title, description: tool.description, inputSchema: inputOf(name) },
      async (args: unknown) => {
        const answer = await app.call(name, args);
        return answer.ok
          ? { content: [{ type: 'text' as const, text: JSON.stringify(answer.data, null, 2) }] }
          : { content: [{ type: 'text' as const, text: answer.message }], isError: true };
      },
    );
  }
  await server.connect(transport);
  return {
    close: async () => {
      app.close();
      await server.close();
    },
  };
}
