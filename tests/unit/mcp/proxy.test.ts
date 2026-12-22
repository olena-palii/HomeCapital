import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CATALOG, INSTRUCTIONS, NOT_OPEN } from '../../../electron/mcp/catalog';
import type { ToolAnswer } from '../../../electron/mcp/catalog';
import { McpSocket, readLines } from '../../../electron/mcp/socket';
import { startProxy } from '../../../electron/mcp/proxy';
import type { Proxy } from '../../../electron/mcp/proxy';

const closing: { close(): Promise<void> }[] = [];

afterEach(async () => {
  for (const each of closing.splice(0).reverse()) await each.close();
});

const socketPath = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-')), 'mcp.sock');

async function connectedClient(at: string): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const proxy: Proxy = await startProxy(at, serverSide, '1.2.0');
  closing.push(proxy);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientSide);
  closing.push(client);
  return client;
}

async function app(at: string, answer: (name: string, args: unknown) => ToolAnswer): Promise<McpSocket> {
  const socket = await McpSocket.listen(at, (name, args) => Promise.resolve(answer(name, args)));
  closing.push(socket);
  return socket;
}

const textOf = (result: Awaited<ReturnType<Client['callTool']>>) =>
  (result.content as { type: string; text: string }[])[0].text;

function rawApp(at: string, reply: (socket: net.Socket, id: number) => void): Promise<{ connections: () => number }> {
  let connections = 0;
  const server = net.createServer((socket) => {
    connections += 1;
    socket.on(
      'data',
      readLines((line) => reply(socket, (JSON.parse(line) as { id: number }).id)),
    );
  });
  closing.push({ close: () => new Promise((resolve) => server.close(() => resolve())) });
  return new Promise((resolve) => server.listen(at, () => resolve({ connections: () => connections })));
}

describe('MCP proxy', () => {
  it('calls made together share one connection to the app and each gets its own answer', async () => {
    const at = socketPath();
    const opened = await rawApp(at, (socket, id) =>
      setTimeout(() => socket.write(`${JSON.stringify({ id, answer: { ok: true, data: id } })}\n`), 20),
    );
    const client = await connectedClient(at);

    const results = await Promise.all([1, 2, 3].map(() => client.callTool({ name: 'get_status', arguments: {} })));

    expect(results.map((result) => result.isError ?? false)).toEqual([false, false, false]);
    expect(new Set(results.map(textOf)).size).toBe(3);
    expect(opened.connections()).toBe(1);
  });

  it('a line of the app that is not JSON is skipped and the answer after it still comes', async () => {
    const at = socketPath();
    await rawApp(at, (socket, id) =>
      socket.write(`not json\n${JSON.stringify({ id, answer: { ok: true, data: 'after' } })}\n`),
    );
    const client = await connectedClient(at);

    expect(textOf(await client.callTool({ name: 'get_status', arguments: {} }))).toBe('"after"');
  });

  it('a call reaches the open app over the socket and answers what the app gives', async () => {
    const at = socketPath();
    const calls: [string, unknown][] = [];
    await app(at, (name, args) => {
      calls.push([name, args]);
      return { ok: true, data: { database: 'own' } };
    });
    const client = await connectedClient(at);

    const result = await client.callTool({ name: 'get_status', arguments: {} });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textOf(result))).toEqual({ database: 'own' });
    expect(calls).toEqual([['get_status', {}]]);
  });

  it('a call while no app listens answers that HomeCapital is not open', async () => {
    const client = await connectedClient(socketPath());

    const result = await client.callTool({ name: 'get_status', arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe(NOT_OPEN);
  });

  it('connects on the next call once the app listens, and again after the app was closed and opened', async () => {
    const at = socketPath();
    const client = await connectedClient(at);
    await client.callTool({ name: 'get_status', arguments: {} });
    const first = await app(at, () => ({ ok: true, data: 'first' }));

    expect(textOf(await client.callTool({ name: 'get_status', arguments: {} }))).toBe('"first"');
    await first.close();
    expect(textOf(await client.callTool({ name: 'get_status', arguments: {} }))).toBe(NOT_OPEN);
    await app(at, () => ({ ok: true, data: 'second' }));
    expect(textOf(await client.callTool({ name: 'get_status', arguments: {} }))).toBe('"second"');
  });

  it('an error answer of the app is an error result with its message', async () => {
    const at = socketPath();
    await app(at, () => ({ ok: false, message: 'Turned off in HomeCapital' }));
    const client = await connectedClient(at);

    const result = await client.callTool({ name: 'export_rules', arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe('Turned off in HomeCapital');
  });

  it('lists every tool of the catalog with its description while the app is closed', async () => {
    const client = await connectedClient(socketPath());

    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name).sort()).toEqual(Object.keys(CATALOG).sort());
    const readTable = tools.find((tool) => tool.name === 'read_table');
    expect(readTable?.description).toBe(CATALOG.read_table.description);
    expect(readTable?.inputSchema.required).toEqual(['table']);
  });

  it('a field update_records does not take is refused, not dropped, and its schema says so', async () => {
    const at = socketPath();
    const calls: unknown[] = [];
    await app(at, (_, args) => {
      calls.push(args);
      return { ok: true, data: {} };
    });
    const client = await connectedClient(at);
    const given = { table: 'expenses', ids: [1], mandatory: true };

    const refused = await client.callTool({ name: 'update_records', arguments: { ...given, amount: 5 } });
    await client.callTool({ name: 'update_records', arguments: given });

    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toMatch(/Not accepted: amount/);
    expect(calls).toEqual([given]);
    const { tools } = await client.listTools();
    expect(tools.find((tool) => tool.name === 'update_records')?.inputSchema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['table', 'ids'],
    });
  });

  it('names the server Home Capital', async () => {
    const client = await connectedClient(socketPath());

    expect(client.getServerVersion()?.name).toBe('Home Capital');
  });

  it('gives Claude the instructions of the server at the start, while the app is closed', async () => {
    const client = await connectedClient(socketPath());

    expect(client.getInstructions()).toBe(INSTRUCTIONS);
  });

  it('the instructions and the descriptions name only tools of the catalog', () => {
    const texts = [INSTRUCTIONS, ...Object.values(CATALOG).map((tool) => tool.description)];
    const named = texts.flatMap(
      (text) => text.match(/\b(?:get|list|read|export|preview|import|restore|describe)_[a-z_]+/g) ?? [],
    );

    expect(named.filter((name) => !(name in CATALOG))).toEqual([]);
    expect(named).toContain('get_status');
  });

  it('each import names the export, the guide, and the preview to use before it', () => {
    expect(CATALOG.import_rules.description).toMatch(/export_rules.*describe_rules_file.*preview_classification/);
    expect(CATALOG.import_statement_formats.description).toMatch(
      /export_statement_formats.*describe_statement_formats_file.*preview_statement_format.*preview_statement_import/,
    );
  });
});
