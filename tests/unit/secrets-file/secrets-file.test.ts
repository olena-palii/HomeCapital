import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { SecretsFile } from '../../../electron/secrets-file';
import { fakeCipher, secretsPath } from './cipher';

describe('SecretsFile', () => {
  it('SecretsFile reads a written secret back, and the file holds no part of it in plain text', () => {
    const file = secretsPath();
    new SecretsFile(file, fakeCipher).write('key', 'u1234-token');
    const secrets = new SecretsFile(file, fakeCipher);
    expect(secrets.has('key')).toBe(true);
    expect(secrets.read('key')).toBe('u1234-token');
    expect(fs.readFileSync(file, 'utf8')).not.toContain('token');
    expect(fs.statSync(file).mode & 0o777).toBe(process.platform === 'win32' ? 0o666 : 0o600);
  });

  it('SecretsFile reads a missing key and an entry that does not decrypt as none', () => {
    const file = secretsPath();
    fs.writeFileSync(file, JSON.stringify({ version: 1, secrets: { other: 'Zm9yZWlnbg==' } }));
    const secrets = new SecretsFile(file, fakeCipher);
    expect(secrets.read('missing')).toBeNull();
    expect(secrets.read('other')).toBeNull();
  });

  it('SecretsFile removes a secret and keeps the others', () => {
    const secrets = new SecretsFile(secretsPath(), fakeCipher);
    secrets.write('first', 'one');
    secrets.write('second', 'two');
    secrets.remove('first');
    expect(secrets.has('first')).toBe(false);
    expect(secrets.read('first')).toBeNull();
    expect(secrets.read('second')).toBe('two');
  });
});
