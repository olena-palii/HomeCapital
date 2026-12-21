import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createServices } from '@services';
import type { RuleInput } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';
import { addBank, format } from '../statement-formats/helpers';

function setup() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'versions-')), 'version.json');
  const names: string[] = [];
  const services = createServices(
    memoryDb(),
    new FakeRatesClient(() => undefined),
    () => NOW,
    (name) => {
      names.push(name);
      return Promise.resolve(file);
    },
  );
  const groceries = unwrap(services.categories.create({ name: 'Groceries' }));
  return { services, groceries, names, saved: () => readFileSync(file, 'utf8') };
}

type Services = ReturnType<typeof setup>['services'];

const ignoreRule = (name: string, values: Partial<RuleInput> = {}): RuleInput => ({
  name,
  conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
  results: [{ action: 'ignore' }],
  level: 'sure',
  ...values,
});

const fileOf = (rules: unknown[]) => JSON.stringify(rules);

const ignoreFileRule = (name: string) => ({
  name,
  enabled: true,
  conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
  results: [{ action: 'ignore' }],
  level: 'sure',
  auto_approve: false,
  priority: 0,
});

const versionsOf = (services: Services, kind: 'rules' | 'statement_formats' = 'rules') =>
  services.versions.list(kind).versions;

describe('VersionService: versions of the rules', () => {
  it('an import of rules keeps the rules from before it as a version with its time, source edits, count, and size', () => {
    const { services } = setup();
    unwrap(services.rules.create(ignoreRule('Zero amounts')));
    const before = services.rules.toFile();

    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));

    const [, oldest] = versionsOf(services);
    expect(oldest).toMatchObject({
      kind: 'rules',
      source: 'edits',
      created_at: Math.floor(NOW.getTime() / 1000),
      items: 8,
      size: Buffer.byteLength(before, 'utf8'),
    });
    expect(unwrap(services.versions.file(oldest.id))).toBe(before);
  });

  it('an import of rules also keeps the rules after it as the newest version with source import', () => {
    const { services } = setup();

    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));

    const [newest] = versionsOf(services);
    expect(newest).toMatchObject({ items: 8, source: 'import' });
    expect(unwrap(services.versions.file(newest.id))).toBe(services.rules.toFile());
  });

  it('an import that asks about stored names, fails, or finds only duplicates keeps no version', () => {
    const { services } = setup();
    unwrap(services.rules.create(ignoreRule('Fees')));

    const asked = unwrap(services.rules.importFile(fileOf([{ ...ignoreFileRule('Fees'), priority: 5 }])));
    expect(asked.existing).toEqual(['Fees']);
    expect(services.rules.importFile('not json').ok).toBe(false);
    expect(unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')]))).duplicates).toBe(1);

    expect(versionsOf(services)).toEqual([]);
  });

  it('a version equal to the latest one of its kind is not kept again', () => {
    const { services } = setup();

    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Zero amounts')])));

    expect(versionsOf(services).map((version) => version.items)).toEqual([9, 8, 7]);
  });

  it('two imports keep three versions: the edits before the first, and the set after each import', () => {
    const { services } = setup();

    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Zero amounts')])));

    expect(versionsOf(services).map((version) => version.source)).toEqual(['import', 'import', 'edits']);
  });

  it('edits on the page after an import are kept as edits before the next import', () => {
    const { services } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    unwrap(services.rules.create(ignoreRule('Added by hand')));
    const edited = services.rules.toFile();

    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Zero amounts')])));

    const [after, edits] = versionsOf(services);
    expect([after.source, edits.source]).toEqual(['import', 'edits']);
    expect(unwrap(services.versions.file(edits.id))).toBe(edited);
  });

  it('edits on the page and then a change by Claude keep the edits as edits and the change as mcp', () => {
    const { services } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    unwrap(services.rules.create(ignoreRule('Added by hand')));
    const edited = services.rules.toFile();

    const replaced = unwrap(services.versions.replace('rules', fileOf([ignoreFileRule('From Claude')]), 'mcp'));

    const [after, edits, imported] = versionsOf(services);
    expect([after.source, edits.source, imported.source]).toEqual(['mcp', 'edits', 'import']);
    expect(unwrap(services.versions.file(edits.id))).toBe(edited);
    expect(replaced.saved_version).toBe(edits.id);
    expect(unwrap(services.versions.file(after.id))).toBe(services.rules.toFile());
  });
});

describe('VersionService.restore: rules', () => {
  it('brings back the whole set: removes rules added since, puts back changed and deleted ones and the built-in rules', () => {
    const { services } = setup();
    const zero = unwrap(services.rules.create(ignoreRule('Zero amounts')));
    const small = unwrap(services.rules.create(ignoreRule('Small amounts')));
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    const [, oldest] = versionsOf(services);
    unwrap(services.rules.update(services.rules.builtIn('transfer').id, { exact_days: 5 }));
    unwrap(services.rules.update(zero.id, { priority: 3 }));
    unwrap(services.rules.delete(small.id));
    unwrap(services.rules.create(ignoreRule('Added later')));

    const restored = unwrap(services.versions.restore(oldest.id));

    expect(restored).toMatchObject({ items: 9, failed: [] });
    expect(services.rules.toFile()).toBe(unwrap(services.versions.file(oldest.id)));
  });

  it('keeps the set from before as a version, so restoring that version undoes it', () => {
    const { services } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    const [, oldest] = versionsOf(services);
    unwrap(services.rules.create(ignoreRule('Added later')));
    const before = services.rules.toFile();

    const { saved_version: saved } = unwrap(services.versions.restore(oldest.id, 'mcp'));

    const [after, edits] = versionsOf(services);
    expect(after).toMatchObject({ source: 'mcp', items: 7, current: true });
    expect(edits).toMatchObject({ id: saved, source: 'edits', items: 9 });
    unwrap(services.versions.restore(saved!));
    expect(services.rules.toFile()).toBe(before);
  });

  it('skips a rule that names a deleted category and lists it, and restores the rest', () => {
    const { services, groceries } = setup();
    const silpo = unwrap(
      services.rules.create(
        ignoreRule('Silpo', { results: [{ action: 'create', table: 'expenses', category_id: groceries.id }] }),
      ),
    );
    unwrap(services.rules.create(ignoreRule('Zero amounts')));
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    const [, oldest] = versionsOf(services);
    unwrap(services.rules.delete(silpo.id));
    unwrap(services.categories.delete(groceries.id));

    const restored = unwrap(services.versions.restore(oldest.id));

    expect(restored.failed).toEqual([{ name: 'Silpo', message: 'Category "Groceries" is not found' }]);
    expect(services.rules.list({ kind: ['custom'], size: 10 }).items.map((rule) => rule.name)).toEqual([
      'Zero amounts',
    ]);
  });
});

describe('VersionService.list', () => {
  it('gives the versions of one kind newest first and their total size, the size in UTF-8 bytes', () => {
    const { services } = setup();
    const north = addBank(services, 'Northbank');
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Комісії')])));
    unwrap(services.statementFormats.create(format(north.id, { name: 'Card' })));
    const file = JSON.parse(services.statementFormats.toFile()) as { formats: { name: string }[] };
    unwrap(
      services.statementFormats.importFile(JSON.stringify({ formats: [{ ...file.formats[0], name: 'Savings' }] })),
    );

    const { versions, total_size: total } = services.versions.list('rules');

    expect(versions.map((version) => version.kind)).toEqual(['rules', 'rules']);
    expect(versions[0].id).toBeGreaterThan(versions[1].id);
    const newest = unwrap(services.versions.file(versions[0].id));
    expect(versions[0].size).toBe(Buffer.byteLength(newest, 'utf8'));
    expect(versions[0].size).toBeGreaterThan(newest.length);
    expect(total).toBe(versions[0].size + versions[1].size);
  });
});

describe('VersionService.list: the current set', () => {
  it('marks the versions equal to the set as it is now as current', () => {
    const { services } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));

    expect(versionsOf(services).map((version) => version.current)).toEqual([true, false]);

    unwrap(services.rules.create(ignoreRule('Added later')));
    expect(versionsOf(services).map((version) => version.current)).toEqual([false, false]);
  });
});

describe('VersionService.save', () => {
  it('keeps the set as it is now as the newest version, and nothing when the newest one equals it', () => {
    const { services } = setup();
    unwrap(services.rules.create(ignoreRule('Zero amounts')));

    const saved = unwrap(services.versions.save('rules'));

    const [newest] = versionsOf(services);
    expect(saved).toEqual({ id: newest.id, added: true });
    expect(newest).toMatchObject({ source: 'saved', items: 8, current: true });
    expect(unwrap(services.versions.save('rules'))).toEqual({ id: newest.id, added: false });
    expect(versionsOf(services)).toHaveLength(1);
  });
});

describe('VersionService: versions of the statement formats', () => {
  it('an import of statement formats keeps the formats before and after it', () => {
    const { services } = setup();
    const north = addBank(services, 'Northbank');
    unwrap(services.statementFormats.create(format(north.id, { name: 'Card' })));
    const before = services.statementFormats.toFile();
    const file = JSON.parse(before) as { formats: { name: string }[] };

    unwrap(
      services.statementFormats.importFile(JSON.stringify({ formats: [{ ...file.formats[0], name: 'Savings' }] })),
    );

    const [after, earlier] = versionsOf(services, 'statement_formats');
    expect(unwrap(services.versions.file(earlier.id))).toBe(before);
    expect(unwrap(services.versions.file(after.id))).toBe(services.statementFormats.toFile());
    expect([after.items, earlier.items]).toEqual([2, 1]);
  });

  it('restore removes formats added since, puts back the others, and skips a format whose institution was deleted', () => {
    const { services } = setup();
    const north = addBank(services, 'Northbank');
    const south = addBank(services, 'Southbank');
    const card = unwrap(services.statementFormats.create(format(north.id, { name: 'Card' })));
    const wallet = unwrap(services.statementFormats.create(format(south.id, { name: 'Wallet' })));
    const file = JSON.parse(services.statementFormats.toFile()) as { formats: { name: string }[] };
    unwrap(
      services.statementFormats.importFile(JSON.stringify({ formats: [{ ...file.formats[0], name: 'Savings' }] })),
    );
    const [, oldest] = versionsOf(services, 'statement_formats');
    unwrap(services.statementFormats.update(card.id, format(north.id, { name: 'Card', header: ['Date', 'Amount'] })));
    unwrap(services.statementFormats.batchDelete([wallet.id]));
    unwrap(services.institutions.delete(south.id));

    const restored = unwrap(services.versions.restore(oldest.id));

    expect(restored).toMatchObject({
      items: 1,
      failed: [{ name: 'Wallet', message: 'Institution "Southbank" is not found' }],
    });
    expect(services.statementFormats.all().map(({ name, header }) => ({ name, header }))).toEqual([
      { name: 'Card', header: ['Date', 'Amount', 'Card'] },
    ]);
  });

  it('the export after a restore equals the content of the version', () => {
    const { services } = setup();
    const north = addBank(services, 'Northbank');
    unwrap(services.statementFormats.create(format(north.id, { name: 'Картка' })));
    unwrap(services.statementFormats.create(format(north.id, { name: 'Card', time_zone: 'Europe/Kyiv' })));
    const file = JSON.parse(services.statementFormats.toFile()) as { formats: { name: string }[] };
    unwrap(
      services.statementFormats.importFile(JSON.stringify({ formats: [{ ...file.formats[0], name: 'Savings' }] })),
    );
    const [, oldest] = versionsOf(services, 'statement_formats');

    unwrap(services.versions.restore(oldest.id));

    expect(services.statementFormats.toFile()).toBe(unwrap(services.versions.file(oldest.id)));
  });
});

describe('VersionService.restore: sources', () => {
  it('a restore in the app keeps the set after it with source restore', () => {
    const { services } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    const [, oldest] = versionsOf(services);

    unwrap(services.versions.restore(oldest.id));

    expect(versionsOf(services).map((version) => version.source)).toEqual(['restore', 'import', 'edits']);
  });
});

describe('VersionService.restore: nothing to write', () => {
  it('a restore that writes nothing keeps no version', () => {
    const { services } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    const [newest] = versionsOf(services);

    const restored = unwrap(services.versions.restore(newest.id));

    expect(restored.saved_version).toBeNull();
    expect(versionsOf(services)).toHaveLength(2);
  });
});

describe('VersionService: the file of a version', () => {
  it('file gives the JSON of a version, download saves it as rules-version-YYYY-MM-DD-HHmm.json, an unknown id fails', async () => {
    const { services, names, saved } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    const [newest] = versionsOf(services);

    expect(unwrap(await services.versions.download(newest.id))).toMatchObject({ saved: true });

    expect(names).toEqual(['rules-version-2026-03-15-1200.json']);
    expect(saved()).toBe(unwrap(services.versions.file(newest.id)));
    expect(services.versions.file(999).ok).toBe(false);
    expect((await services.versions.download(999)).ok).toBe(false);
  });
});

describe('VersionService.delete', () => {
  it('removes one version and fails for an unknown id', () => {
    const { services } = setup();
    unwrap(services.rules.importFile(fileOf([ignoreFileRule('Fees')])));
    const [newest, oldest] = versionsOf(services);

    expect(unwrap(services.versions.delete(oldest.id))).toEqual({ deleted: 1 });

    expect(versionsOf(services).map((version) => version.id)).toEqual([newest.id]);
    expect(services.versions.delete(oldest.id).ok).toBe(false);
  });
});
