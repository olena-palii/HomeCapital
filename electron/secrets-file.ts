import fs from 'node:fs';
import { log } from '@logger';
import type { SecretStore } from '@services/bank-connections';

const VERSION = 1;
const OWNER_ONLY = 0o600;

export type Cipher = {
  available(): boolean;
  encrypt(text: string): Buffer;
  decrypt(encrypted: Buffer): string;
};

const takenAsNone = (): void => {};

export class SecretsFile implements SecretStore {
  constructor(
    private readonly file: string,
    private readonly cipher: Cipher,
  ) {}

  unavailable() {
    return this.cipher.available() ? null : ('no-encryption' as const);
  }

  has(key: string): boolean {
    return typeof this.secrets()[key] === 'string';
  }

  read(key: string): string | null {
    const encrypted = this.secrets()[key];
    if (typeof encrypted !== 'string') return null;
    try {
      return this.cipher.decrypt(Buffer.from(encrypted, 'base64'));
    } catch {
      takenAsNone();
    }
    log.warn(`Secret ${key} cannot be decrypted`);
    return null;
  }

  write(key: string, secret: string): void {
    if (!this.cipher.available()) throw new Error('This computer cannot encrypt secrets');
    this.save({ ...this.secrets(), [key]: this.cipher.encrypt(secret).toString('base64') });
  }

  remove(key: string): void {
    if (!this.has(key)) return;
    const secrets = this.secrets();
    delete secrets[key];
    this.save(secrets);
  }

  private save(secrets: Record<string, unknown>): void {
    const writtenBesideThenSwappedIn = `${this.file}.writing`;
    fs.rmSync(writtenBesideThenSwappedIn, { force: true });
    fs.writeFileSync(writtenBesideThenSwappedIn, `${JSON.stringify({ version: VERSION, secrets }, null, 2)}\n`, {
      mode: OWNER_ONLY,
    });
    fs.renameSync(writtenBesideThenSwappedIn, this.file);
  }

  private secrets(): Record<string, unknown> {
    if (!fs.existsSync(this.file)) return {};
    try {
      const content = JSON.parse(fs.readFileSync(this.file, 'utf8')) as { secrets?: unknown } | null;
      const secrets = content?.secrets;
      if (typeof secrets === 'object' && secrets !== null && !Array.isArray(secrets))
        return { ...(secrets as Record<string, unknown>) };
    } catch {
      takenAsNone();
    }
    log.warn(`Secrets file ${this.file} cannot be read: it has no secrets`);
    return {};
  }
}

export const demoSecrets: SecretStore = {
  unavailable: () => 'demo',
  has: () => false,
  read: () => null,
  write: () => {
    throw new Error('The demo keeps no secrets');
  },
  remove: () => {},
};
