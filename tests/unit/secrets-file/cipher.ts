import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Cipher } from '../../../electron/secrets-file';

const MARK = 'sealed:';

export const fakeCipher: Cipher = {
  available: () => true,
  encrypt: (text) => Buffer.from(MARK + [...text].reverse().join('')),
  decrypt: (encrypted) => {
    const sealed = encrypted.toString();
    if (!sealed.startsWith(MARK)) throw new Error('Cannot decrypt');
    return [...sealed.slice(MARK.length)].reverse().join('');
  },
};

export function secretsPath(): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'secrets-')), 'secrets.json');
}
