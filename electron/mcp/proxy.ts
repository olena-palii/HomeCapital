import net from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { CATALOG, INSTRUCTIONS, NOT_OPEN } from './catalog';
import type { ToolAnswer, ToolName } from './catalog';
import { readLines } from './socket';
import type { SocketResponse } from './socket';

class AppConnection {
  private socket: net.Socket | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, (answer: ToolAnswer) => void>();

  constructor(private readonly socketPath: string) {}

  async call(name: string, args: unknown): Promise<ToolAnswer> {
    const socket = await this.connected();
    if (!socket) return { ok: false, message: NOT_OPEN };
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      socket.write(`${JSON.stringify({ id, name, args })}\n`);
    });
  }

  close(): void {
    this.socket?.destroy();
  }

  private connected(): Promise<net.Socket | null> {
    if (this.socket && !this.socket.destroyed) return Promise.resolve(this.socket);
    return new Promise((resolve) => {
      const socket = net.connect(this.socketPath);
      socket.once('connect', () => {
        this.socket = socket;
        resolve(socket);
      });
      socket.on(
        'data',
        readLines((line) => {
          const { id, answer } = JSON.parse(line) as SocketResponse;
          this.pending.get(id)?.(answer);
          this.pending.delete(id);
        }),
      );
      socket.on('error', () => {
        socket.destroy();
        resolve(null);
      });
      socket.on('close', () => {
        if (this.socket === socket) this.socket = null;
        for (const answer of this.pending.values()) answer({ ok: false, message: NOT_OPEN });
        this.pending.clear();
      });
    });
  }
}

export type Proxy = { close(): Promise<void> };

export async function startProxy(socketPath: string, transport: Transport, version: string): Promise<Proxy> {
  const app = new AppConnection(socketPath);
  const server = new McpServer({ name: 'home-capital', version }, { instructions: INSTRUCTIONS });
  for (const [name, tool] of Object.entries(CATALOG) as [ToolName, (typeof CATALOG)[ToolName]][]) {
    server.registerTool(
      name,
      { title: tool.title, description: tool.description, inputSchema: tool.input },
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
