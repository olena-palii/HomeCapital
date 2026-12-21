import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tempFolder } from '../db/files';
import { downloadInstaller } from '../../../electron/installer-file';

const temp = tempFolder();
const installer = Buffer.from('the bytes of an installer '.repeat(4000));
const sha512Of = (bytes: Buffer) => crypto.createHash('sha512').update(bytes).digest('base64');

let server: http.Server | null = null;

afterEach(() => {
  server?.close();
  server = null;
});

async function serving(bytes: Buffer): Promise<string> {
  server = http.createServer((_, response) => {
    response.writeHead(200, { 'content-length': bytes.length });
    response.end(bytes);
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/HomeCapital-Mac-1.2.0-Installer.dmg`;
}

describe('downloadInstaller', () => {
  it('saves the installer under its name into the folder, telling the percent downloaded', async () => {
    const url = await serving(installer);
    const told: number[] = [];

    const file = await downloadInstaller({
      url,
      sha512: sha512Of(installer),
      folder: path.join(temp.dir, 'updates'),
      onProgress: (percent) => told.push(percent),
    });

    expect(file).toBe(path.join(temp.dir, 'updates', 'HomeCapital-Mac-1.2.0-Installer.dmg'));
    expect(fs.readFileSync(file).equals(installer)).toBe(true);
    expect(told[told.length - 1]).toBe(100);
  });

  it('refuses an installer whose checksum differs, and leaves nothing of it in the folder', async () => {
    const url = await serving(installer);
    const folder = path.join(temp.dir, 'updates');

    const refused = downloadInstaller({ url, sha512: sha512Of(Buffer.from('other')), folder, onProgress: () => {} });

    await expect(refused).rejects.toThrow('the download is damaged');
    expect(fs.readdirSync(folder)).toEqual([]);
  });

  it('removes the installers of earlier updates from the folder', async () => {
    const url = await serving(installer);
    const folder = path.join(temp.dir, 'updates');
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, 'HomeCapital-Mac-1.1.5-Installer.dmg'), 'old');

    await downloadInstaller({ url, sha512: sha512Of(installer), folder, onProgress: () => {} });

    expect(fs.readdirSync(folder)).toEqual(['HomeCapital-Mac-1.2.0-Installer.dmg']);
  });
});
