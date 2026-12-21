import { describe, expect, it } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';
import { addBank, format } from '../statement-formats/helpers';

const ignoreFileRule = (name: string) => ({
  name,
  enabled: true,
  conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
  results: [{ action: 'ignore' }],
  level: 'sure',
  auto_approve: false,
  priority: 0,
});

function setup() {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}

const customNames = (services: ReturnType<typeof setup>) =>
  services.rules
    .list({ size: 100 })
    .items.filter((rule) => rule.kind === 'custom')
    .map((rule) => rule.name);

describe('VersionService.replace', () => {
  it('replaces all rules with the file and keeps the rules of before as a version with its source', () => {
    const services = setup();
    unwrap(
      services.rules.create({
        name: 'Old',
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        results: [{ action: 'ignore' }],
        level: 'sure',
      }),
    );
    const before = services.rules.toFile();
    const kept = services.versions.list('rules').versions.length;

    const replaced = unwrap(services.versions.replace('rules', JSON.stringify([ignoreFileRule('New')]), 'mcp'));

    expect(customNames(services)).toEqual(['New']);
    expect(replaced.failed).toEqual([]);
    const versions = services.versions.list('rules').versions;
    expect(versions).toHaveLength(kept + 2);
    expect(versions[0]).toMatchObject({ source: 'mcp', current: true });
    expect(versions[1]).toMatchObject({ id: replaced.saved_version, source: 'edits' });
    expect(unwrap(services.versions.file(versions[1].id))).toBe(before);
  });

  it('replaces all statement formats and keeps the formats of before', () => {
    const services = setup();
    const north = addBank(services, 'Northbank');
    unwrap(services.statementFormats.create(format(north.id, { name: 'Old' })));
    const file = JSON.parse(services.statementFormats.toFile()) as { formats: { name: string }[] };
    file.formats[0].name = 'New';

    const replaced = unwrap(services.versions.replace('statement_formats', JSON.stringify(file), 'mcp'));

    expect(services.statementFormats.all().map((each) => each.name)).toEqual(['New']);
    const [after, edits] = services.versions.list('statement_formats').versions;
    expect(after).toMatchObject({ source: 'mcp', items: 1, current: true });
    expect(edits).toMatchObject({ id: replaced.saved_version, source: 'edits', items: 1 });
  });

  it('a file equal to the current set changes nothing and keeps no version', () => {
    const services = setup();
    unwrap(services.rules.importFile(JSON.stringify([ignoreFileRule('Same')]), { replace: true }));
    const kept = services.versions.list('rules').versions.length;

    const replaced = unwrap(services.versions.replace('rules', services.rules.toFile(), 'mcp'));

    expect(replaced.saved_version).toBeNull();
    expect(services.versions.list('rules').versions).toHaveLength(kept);
  });

  it('a broken file changes nothing and keeps no version', () => {
    const services = setup();
    unwrap(services.rules.importFile(JSON.stringify([ignoreFileRule('Kept')]), { replace: true }));
    const kept = services.versions.list('rules').versions.length;

    const replaced = services.versions.replace('rules', '{ not json', 'mcp');

    expect(replaced.ok).toBe(false);
    expect(customNames(services)).toEqual(['Kept']);
    expect(services.versions.list('rules').versions).toHaveLength(kept);
  });
});
