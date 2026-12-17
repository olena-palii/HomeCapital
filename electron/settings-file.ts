import fs from 'node:fs';
import { log } from '@logger';

/**
 * One section of `settings.json`: the settings of the computer that the main process keeps, never in the database,
 * so a restored backup does not bring them along.
 */
export class SettingsFile {
  /**
   * @param file - the settings file, `settings.json` in the folder of the app.
   * @param section - the key of the section in the file.
   */
  constructor(
    private readonly file: string,
    private readonly section: string,
  ) {}

  /** @returns the section as it was written, or `undefined` when the file has none. */
  read(): unknown {
    return this.sections()[this.section];
  }

  /**
   * Writes the section and keeps the others of the file. The file is written beside it and swapped in, so a write
   * that fails leaves the file as it was.
   * @param value - plain data.
   */
  write(value: unknown): void {
    const sections = { ...this.sections(), [this.section]: value };
    const written = `${this.file}.writing`;
    fs.writeFileSync(written, `${JSON.stringify(sections, null, 2)}\n`);
    fs.renameSync(written, this.file);
  }

  /** Every section of the file; none when it does not exist or cannot be read, so the next write makes it again. */
  private sections(): Record<string, unknown> {
    if (!fs.existsSync(this.file)) return {};
    try {
      const sections: unknown = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (typeof sections === 'object' && sections !== null && !Array.isArray(sections))
        return sections as Record<string, unknown>;
    } catch {
      // Taken as empty below.
    }
    log.warn(`Settings file ${this.file} cannot be read: its settings are the defaults`);
    return {};
  }
}
