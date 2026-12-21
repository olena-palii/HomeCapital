import { describe, expect, it } from 'vitest';
import { unwrap } from '../helpers';
import { dataOf, ignoreFileRule, messageOf, setupTools } from './helpers';

function withRuleVersions(access: Parameters<typeof setupTools>[0] = {}) {
  const setup = setupTools(access);
  unwrap(setup.services.rules.importFile(JSON.stringify([ignoreFileRule('First')]), { replace: true }));
  unwrap(setup.services.rules.importFile(JSON.stringify([ignoreFileRule('Second')]), { replace: true }));
  return setup;
}

describe('McpTools: versions', () => {
  it('list_versions answers the versions of a kind as Versions shows them', async () => {
    const { tools, services } = withRuleVersions();

    expect(await dataOf(tools.call('list_versions', { kind: 'rules' }))).toEqual(services.versions.list('rules'));
  });

  it('get_version answers the file of one version', async () => {
    const { tools, services } = withRuleVersions();
    const [latest] = services.versions.list('rules').versions;

    expect(await dataOf(tools.call('get_version', { id: latest.id }))).toEqual(
      JSON.parse(unwrap(services.versions.file(latest.id))),
    );
  });

  it('restore_version restores, keeps the set after it with source mcp, and tells the pages', async () => {
    const { tools, services, written } = withRuleVersions({ rules: 'write' });
    const listed = services.versions.list('rules').versions;
    const oldest = listed[listed.length - 1];
    const before = services.rules.toFile();

    const restored = (await dataOf(tools.call('restore_version', { id: oldest.id }))) as {
      saved_version: number | null;
    };

    expect(services.rules.toFile()).toBe(unwrap(services.versions.file(oldest.id)));
    expect(restored.saved_version === null || unwrap(services.versions.file(restored.saved_version)) === before).toBe(
      true,
    );
    expect(services.versions.list('rules').versions[0]).toMatchObject({ source: 'mcp', current: true });
    expect(written).toEqual([1]);
  });

  it('restore_version of the version equal to the current set does not tell the pages', async () => {
    const { tools, services, written } = withRuleVersions({ rules: 'write' });
    const [latest] = services.versions.list('rules').versions;

    const restored = (await dataOf(tools.call('restore_version', { id: latest.id }))) as {
      saved_version: number | null;
    };

    expect(restored.saved_version).toBeNull();
    expect(written).toEqual([]);
  });

  it('versions need Read of their kind to be read and Write to be restored', async () => {
    const { tools, services } = withRuleVersions({ rules: 'off' });
    const [latest] = services.versions.list('rules').versions;

    expect(await messageOf(tools.call('list_versions', { kind: 'rules' }))).toMatch(/Classification Rules needs Read/);
    expect(await messageOf(tools.call('get_version', { id: latest.id }))).toMatch(/Classification Rules needs Read/);
    expect(await messageOf(tools.call('restore_version', { id: latest.id }))).toMatch(
      /Classification Rules needs Write/,
    );
  });

  it('a version that does not exist answers that it is not found', async () => {
    expect(await messageOf(setupTools({ rules: 'write' }).tools.call('restore_version', { id: 999 }))).toMatch(/999/);
  });
});
