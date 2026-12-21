import { describe, expect, it } from 'vitest';
import { unwrap } from '../helpers';
import { addBank, format } from '../statement-formats/helpers';
import { dataOf, ignoreFileRule, messageOf, setupTools } from './helpers';

const customNames = (services: ReturnType<typeof setupTools>['services']) =>
  services.rules
    .list({ size: 100 })
    .items.filter((rule) => rule.kind === 'custom')
    .map((rule) => rule.name);

describe('McpTools: writes', () => {
  it('import_rules replaces all rules, keeps the rules after it as mcp, and tells the pages', async () => {
    const { tools, services, written } = setupTools({ rules: 'write' });
    unwrap(services.rules.importFile(JSON.stringify([ignoreFileRule('Old')]), { replace: true }));
    const before = services.rules.toFile();

    const replaced = (await dataOf(
      tools.call('import_rules', { rules_json: JSON.stringify([ignoreFileRule('New')]) }),
    )) as { saved_version: number };

    expect(customNames(services)).toEqual(['New']);
    expect(unwrap(services.versions.file(replaced.saved_version))).toBe(before);
    expect(
      services.versions
        .list('rules')
        .versions.map((v) => v.source)
        .slice(0, 2),
    ).toEqual(['mcp', 'import']);
    expect(written).toEqual([1]);
  });

  it('import_statement_formats replaces all formats and keeps the formats of before as edits', async () => {
    const { tools, services, written } = setupTools({ formats: 'write' });
    const north = addBank(services, 'Northbank');
    unwrap(services.statementFormats.create(format(north.id, { name: 'Old' })));
    const file = JSON.parse(services.statementFormats.toFile()) as { formats: { name: string }[] };
    file.formats[0].name = 'New';

    const replaced = (await dataOf(tools.call('import_statement_formats', { formats_json: JSON.stringify(file) }))) as {
      saved_version: number;
    };

    expect(services.statementFormats.all().map((each) => each.name)).toEqual(['New']);
    expect(
      services.versions.list('statement_formats').versions.find((v) => v.id === replaced.saved_version)?.source,
    ).toBe('edits');
    expect(written).toEqual([1]);
  });

  it('import_rules of the rules as they are does not tell the pages', async () => {
    const { tools, services, written } = setupTools({ rules: 'write' });
    unwrap(services.rules.importFile(JSON.stringify([ignoreFileRule('Same')]), { replace: true }));

    const replaced = (await dataOf(tools.call('import_rules', { rules_json: services.rules.toFile() }))) as {
      saved_version: number | null;
    };

    expect(replaced.saved_version).toBeNull();
    expect(written).toEqual([]);
  });

  it('a write tool with Read only answers the switch error and writes nothing', async () => {
    const { tools, services, written } = setupTools({ rules: 'read', formats: 'read' });
    unwrap(services.rules.importFile(JSON.stringify([ignoreFileRule('Kept')]), { replace: true }));

    expect(await messageOf(tools.call('import_rules', { rules_json: JSON.stringify([]) }))).toBe(
      'Turned off in HomeCapital: Settings > Claude MCP > Classification Rules needs Write. Ask the user to allow it there.',
    );
    expect(await messageOf(tools.call('import_statement_formats', { formats_json: '{"formats":[]}' }))).toMatch(
      /Statement Formats needs Write/,
    );
    expect(customNames(services)).toEqual(['Kept']);
    expect(written).toEqual([]);
  });

  it('a broken file answers its error and tells the pages nothing', async () => {
    const { tools, written } = setupTools({ rules: 'write' });

    expect(await messageOf(tools.call('import_rules', { rules_json: '{ no' }))).toBe('The file is not a file of rules');
    expect(written).toEqual([]);
  });
});
