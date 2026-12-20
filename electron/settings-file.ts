import fs from 'node:fs';
import { log } from '@logger';

const takenAsEmpty = (): void => {};

export class SettingsFile {
  constructor(
    private readonly file: string,
    private readonly section: string,
  ) {}

  read(): unknown {
    return this.sections()[this.section];
  }

  write(value: unknown): void {
    const sections = { ...this.sections(), [this.section]: value };
    const writtenBesideThenSwappedIn = `${this.file}.writing`;
    fs.writeFileSync(writtenBesideThenSwappedIn, `${JSON.stringify(sections, null, 2)}\n`);
    fs.renameSync(writtenBesideThenSwappedIn, this.file);
  }

  private sections(): Record<string, unknown> {
    if (!fs.existsSync(this.file)) return {};
    try {
      const sections: unknown = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (typeof sections === 'object' && sections !== null && !Array.isArray(sections))
        return sections as Record<string, unknown>;
    } catch {
      takenAsEmpty();
    }
    log.warn(`Settings file ${this.file} cannot be read: its settings are the defaults`);
    return {};
  }
}
