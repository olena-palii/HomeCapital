import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { SecretsFile, demoSecrets } from '../../../electron/secrets-file';
import { fakeCipher, secretsPath } from './cipher';

describe('SecretsFile refusals', () => {
  it('SecretsFile throws on a write without encryption and creates no file', () => {
    const file = secretsPath();
    const secrets = new SecretsFile(file, { ...fakeCipher, available: () => false });
    expect(secrets.unavailable()).toBe('no-encryption');
    expect(() => secrets.write('key', 'token')).toThrow();
    expect(fs.existsSync(file)).toBe(false);
  });

  it('SecretsFile reads a broken file as empty and replaces it at the next write', () => {
    const file = secretsPath();
    fs.writeFileSync(file, '{ broken');
    const secrets = new SecretsFile(file, fakeCipher);
    expect(secrets.has('key')).toBe(false);
    expect(secrets.read('key')).toBeNull();
    secrets.write('key', 'token');
    expect(secrets.read('key')).toBe('token');
  });

  it('demoSecrets is unavailable for the demo and holds nothing', () => {
    expect(demoSecrets.unavailable()).toBe('demo');
    expect(demoSecrets.read('key')).toBeNull();
    expect(() => demoSecrets.write('key', 'token')).toThrow();
  });
});
