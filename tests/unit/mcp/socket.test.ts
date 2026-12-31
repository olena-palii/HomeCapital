import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { McpSocket, readLines, socketPathFor } from '../../../electron/mcp/socket';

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

describe('McpSocket: safety', () => {
  it.skipIf(process.platform === 'win32')('the socket file can be opened only by its owner', async () => {
    const at = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-')), 'mcp.sock');
    opened.push(await McpSocket.listen(at, (name) => Promise.resolve({ ok: true, data: name })));

    expect(fs.statSync(at).mode & 0o777).toBe(0o600);
  });

  it('an error of the server after it listens does not throw, and the socket still answers', async () => {
    const at = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-')), 'mcp.sock');
    const socket = await McpSocket.listen(at, (name) => Promise.resolve({ ok: true, data: name }));
    opened.push(socket);
    const { server } = socket as unknown as { server: net.Server };

    expect(() => server.emit('error', new Error('EMFILE'))).not.toThrow();
    expect(JSON.parse(await ask(at, JSON.stringify({ id: 2, name: 'get_status', args: {} })))).toEqual({
      id: 2,
      answer: { ok: true, data: 'get_status' },
    });
  });
});

describe('readLines', () => {
  it('keeps a character that is split between two chunks', () => {
    const line = JSON.stringify({ header: 'Призначення платежу', note: 'Částka' });
    const bytes = Buffer.from(`${line}\n`);
    const insideCharacter = bytes.indexOf(Buffer.from('П')) + 1;
    const lines: string[] = [];
    const read = readLines((each) => lines.push(each));

    read(bytes.subarray(0, insideCharacter));
    read(bytes.subarray(insideCharacter));

    expect(lines).toEqual([line]);
  });

  it('keeps the unfinished character of one reader out of another', () => {
    const bytes = Buffer.from('Дата\n');
    const first: string[] = [];
    const second: string[] = [];
    const readFirst = readLines((each) => first.push(each));
    const readSecond = readLines((each) => second.push(each));

    readFirst(bytes.subarray(0, 1));
    readSecond('Сума\n');
    readSecond(bytes);
    readFirst(bytes.subarray(1));

    expect(first).toEqual(['Дата']);
    expect(second).toEqual(['Сума', 'Дата']);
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
