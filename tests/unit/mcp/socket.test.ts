import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { McpSocket, socketPathFor } from '../../../electron/mcp/socket';

const opened: McpSocket[] = [];

afterEach(async () => {
  for (const socket of opened.splice(0)) await socket.close();
});

function ask(at: string, line: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const client = net.connect(at, () => client.write(`${line}\n`));
    client.once('data', (data) => {
      client.destroy();
      resolve(data.toString().trim());
    });
    client.once('error', reject);
  });
}

describe('McpSocket', () => {
  it('removes a stale socket file and answers on it', async () => {
    const at = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-')), 'mcp.sock');
    fs.writeFileSync(at, '');
    opened.push(await McpSocket.listen(at, (name) => Promise.resolve({ ok: true, data: name })));

    const answer = await ask(at, JSON.stringify({ id: 7, name: 'get_status', args: {} }));

    expect(JSON.parse(answer)).toEqual({ id: 7, answer: { ok: true, data: 'get_status' } });
  });

  it('answers a failure of the handler as an error with its message', async () => {
    const at = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-')), 'mcp.sock');
    opened.push(await McpSocket.listen(at, () => Promise.reject(new Error('broken'))));

    const answer = await ask(at, JSON.stringify({ id: 1, name: 'get_status', args: {} }));

    expect(JSON.parse(answer)).toEqual({ id: 1, answer: { ok: false, message: 'broken' } });
  });
});

describe('socketPathFor', () => {
  it('is mcp.sock in the data folder when the path fits', () => {
    expect(socketPathFor('/Users/me/Library/Application Support/home-capital', 'darwin', '/tmp')).toBe(
      '/Users/me/Library/Application Support/home-capital/mcp.sock',
    );
  });

  it('falls back to the temp folder, one name per data folder, when the path is too long', () => {
    const long = `/Users/me/${'deep/'.repeat(20)}home-capital`;
    const other = `/Users/me/${'deeper/'.repeat(20)}home-capital`;

    const at = socketPathFor(long, 'darwin', '/tmp');

    expect(at).toMatch(/^\/tmp\/home-capital-[0-9a-f]{12}\.sock$/);
    expect(socketPathFor(other, 'darwin', '/tmp')).not.toBe(at);
  });

  it('is a named pipe on Windows', () => {
    expect(socketPathFor('C:\\Users\\me\\AppData\\Roaming\\home-capital', 'win32', 'C:\\Temp')).toMatch(
      /^\\\\\.\\pipe\\home-capital-[0-9a-f]{12}$/,
    );
  });
});
