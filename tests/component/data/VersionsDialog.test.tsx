import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { VersionsDialog } from '../../../src/components/data';
import type { VersionsDialogProps } from '../../../src/components/data';
import { formatDateTime } from '../../../src/format/formatters';

const AT = Math.floor(new Date(2026, 2, 15, 12, 30).getTime() / 1000);

const versions: VersionsDialogProps['versions'] = [
  { id: 2, created_at: AT + 60, source: 'mcp', items: 9, size: 2048 },
  { id: 1, created_at: AT, source: 'manual', items: 1, size: 512 },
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
      onClose={() => {}}
      {...props}
    />
  );
}

describe('VersionsDialog', () => {
  it('lists date and time, source, count, and size of each version, and the total', async () => {
    const screen = await render(dialogOf());

    const dialog = screen.getByRole('dialog', { name: 'Versions' });
    const rows = dialog.getByRole('row');
    await expect.element(rows.nth(1)).toHaveTextContent(`${formatDateTime(AT + 60)}Claude9 rules2 KB`);
    await expect.element(rows.nth(2)).toHaveTextContent(`${formatDateTime(AT)}Manual1 rule512 B`);
    await expect.element(dialog.getByText('Total size: 2.5 KB')).toBeVisible();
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
    await expect
      .element(dialog.getByText('No versions yet. A version is kept before and after each import.'))
      .toBeVisible();
    expect(dialog.getByRole('table').query()).toBeNull();
  });
});
