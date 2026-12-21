import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { VersionsDialog } from '../../../src/components/data';
import type { VersionsDialogProps } from '../../../src/components/data';
import { formatDateTime } from '../../../src/format/formatters';
import { tokenColor } from '../token-color';
import { shownTooltip } from '../tooltip';
import { defaultTestViewport, viewportOfOpeningAppWindow } from '../viewport';

const AT = Math.floor(new Date(2026, 2, 15, 12, 30).getTime() / 1000);

const versions: VersionsDialogProps['versions'] = [
  { id: 2, created_at: AT + 60, source: 'mcp', items: 9, size: 2048, current: true },
  { id: 1, created_at: AT, source: 'manual', items: 1, size: 512, current: false },
];

function dialogOf(props: Partial<VersionsDialogProps> = {}) {
  return (
    <VersionsDialog
      noun="rule"
      versions={versions}
      totalSize={2560}
      onRestore={() => Promise.resolve(null)}
      onDownload={() => {}}
      onDelete={() => Promise.resolve(null)}
      onSave={() => Promise.resolve(null)}
      onClose={() => {}}
      {...props}
    />
  );
}

describe('VersionsDialog', () => {
  it('lists date and time, source, count, and size of each version, and the total above the table on the right', async () => {
    const screen = await render(dialogOf());

    const dialog = screen.getByRole('dialog', { name: 'Versions' });
    const rows = dialog.getByRole('row');
    await expect.element(rows.nth(1)).toHaveTextContent(`${formatDateTime(AT + 60)}Claude9 rules2 KB`);
    await expect.element(rows.nth(2)).toHaveTextContent(`${formatDateTime(AT)}Manual1 rule512 B`);
    await expect.element(dialog.getByText('Total size: 2.5 KB')).toBeVisible();
    const total = dialog.getByText('Total size: 2.5 KB').element().getBoundingClientRect();
    const table = dialog.getByRole('table').element().parentElement!.getBoundingClientRect();
    expect(total.bottom).toBeLessThanOrEqual(table.top);
    expect(Math.round(total.right)).toBe(Math.round(table.right));
  });

  it('Restore and Delete ask first and call back on confirm; Download JSON calls back at once', async () => {
    const onRestore = vi.fn(() => Promise.resolve(null));
    const onDelete = vi.fn(() => Promise.resolve(null));
    const onDownload = vi.fn();
    const screen = await render(dialogOf({ onRestore, onDelete, onDownload }));
    const rows = screen.getByRole('dialog', { name: 'Versions' }).getByRole('row');

    await rows.nth(2).getByRole('button', { name: 'Download JSON' }).click();
    expect(onDownload).toHaveBeenCalledWith(1);

    await rows.nth(1).getByRole('button', { name: 'Restore' }).click();
    const restore = screen.getByRole('dialog', { name: 'Restore Version' });
    await expect.element(restore.getByText(formatDateTime(AT + 60))).toBeVisible();
    expect(onRestore).not.toHaveBeenCalled();
    await restore.getByRole('button', { name: 'Restore' }).click();
    expect(onRestore).toHaveBeenCalledWith(2);
    await expect.element(restore).not.toBeInTheDocument();

    await rows.nth(2).getByRole('button', { name: 'Delete' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    expect(onDelete).not.toHaveBeenCalled();
    await confirm.getByRole('button', { name: 'Delete' }).click();
    expect(onDelete).toHaveBeenCalledWith(1);
    await expect.element(confirm).not.toBeInTheDocument();
  });

  it('with no versions says so', async () => {
    const screen = await render(dialogOf({ versions: [], totalSize: 0 }));

    const dialog = screen.getByRole('dialog', { name: 'Versions' });
    await expect.element(dialog.getByText('No versions yet')).toBeVisible();
    expect(dialog.getByText(/Total size/).query()).toBeNull();
  });

  it('marks with a green icon the version equal to the current rules, and with an orange one the others', async () => {
    const screen = await render(dialogOf());
    const rows = screen.getByRole('dialog', { name: 'Versions' }).getByRole('row');

    const same = rows.nth(1).getByRole('img', { name: 'Same as the current rules' });
    const other = rows.nth(2).getByRole('img', { name: 'Differs from the current rules' });
    await expect.element(same).toBeVisible();
    expect(getComputedStyle(same.element()).color).toBe(tokenColor('success'));
    expect(getComputedStyle(other.element()).color).toBe(tokenColor('warning'));
    await other.hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Differs from the current rules');
  });

  it('Search keeps the versions whose date and time or source has the text', async () => {
    const screen = await render(dialogOf());
    const dialog = screen.getByRole('dialog', { name: 'Versions' });
    const search = dialog.getByRole('textbox', { name: 'Search' });
    const dates = () =>
      [...dialog.getByRole('table').element().querySelectorAll('tbody tr:not([aria-hidden])')].map(
        (row) => row.querySelector('td')?.textContent,
      );

    await search.fill('claude');
    await expect.poll(dates).toEqual([formatDateTime(AT + 60)]);

    await search.fill(formatDateTime(AT));
    await expect.poll(dates).toEqual([formatDateTime(AT)]);

    await search.fill('nothing like it');
    await expect.element(dialog.getByText('No matching records')).toBeVisible();
    await dialog.getByRole('button', { name: 'Clear search and filters' }).click();
    await expect.poll(dates).toEqual([formatDateTime(AT + 60), formatDateTime(AT)]);
  });

  it('the footer has Cancel, which closes the dialog, and Save Version, which keeps the current rules', async () => {
    const onSave = vi.fn(() => Promise.resolve(null));
    const onClose = vi.fn();
    const changed = versions.map((version) => ({ ...version, current: false }));
    const screen = await render(dialogOf({ versions: changed, onSave, onClose }));
    const dialog = screen.getByRole('dialog', { name: 'Versions' });

    await dialog.getByRole('button', { name: 'Save Version' }).click();
    expect(onSave).toHaveBeenCalledTimes(1);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Save Version is disabled while the newest version is the current rules', async () => {
    const screen = await render(dialogOf());

    await expect
      .element(screen.getByRole('dialog', { name: 'Versions' }).getByRole('button', { name: 'Save Version' }))
      .toBeDisabled();
  });

  it('with many versions only the table scrolls: the search and the total stay in place', async () => {
    await viewportOfOpeningAppWindow();
    onTestFinished(defaultTestViewport);
    const many = Array.from({ length: 30 }, (_, index) => ({
      id: index + 1,
      created_at: AT + index * 60,
      source: 'manual' as const,
      items: 5,
      size: 1024,
      current: false,
    }));
    const screen = await render(dialogOf({ versions: many }));
    const dialog = screen.getByRole('dialog', { name: 'Versions' });
    await expect.element(dialog.getByRole('table')).toBeVisible();

    const scrolling = (from: Element): Element[] => {
      const found: Element[] = [];
      for (let node: Element | null = from; node && node !== dialog.element(); node = node.parentElement) {
        const { overflowY } = getComputedStyle(node);
        if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) found.push(node);
      }
      return found;
    };
    const [box] = scrolling(dialog.getByRole('table').element());
    expect(box).toBeDefined();
    expect(box.contains(dialog.getByRole('textbox', { name: 'Search' }).element())).toBe(false);
    expect(box.contains(dialog.getByText(/Total size/).element())).toBe(false);
  });
});
