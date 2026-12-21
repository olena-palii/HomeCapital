import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { SettingsDialog } from '../../../src/components/settings';
import { bankProps } from './bank-props';
import type { BackupsProps, BackupsState } from '../../../src/components/settings';
import { defaultAppearance } from '../../../src/styles/theme';

const keptThree: BackupsState = {
  enabled: true,
  folder: '/Users/me/Backups',
  frequency: 'daily',
  keep: 3,
  last_backup: null,
  last_attempt: null,
};

function dialog(state: BackupsState) {
  const backups: BackupsProps = {
    state,
    refusal: null,
    onChange: vi.fn(),
    onChooseFolder: vi.fn(),
    onRunNow: vi.fn(() => Promise.resolve(null)),
  };
  return (
    <SettingsDialog
      appearance={defaultAppearance}
      onAppearanceChange={() => {}}
      backups={backups}
      banks={bankProps()}
      claude={{ state: null, refusal: null, onChange: vi.fn(), onCopy: () => Promise.resolve(true) }}
      updates={{
        state: null,
        onCheck: () => {},
        onInstall: () => {},
        onReleaseNotes: () => {},
        onAutomaticChange: () => {},
      }}
      initialPage="backups"
      onClose={() => {}}
    />
  );
}

describe('BackupsPage, reasons', () => {
  it('Keep starts again from each value the backend keeps, so a typed number it refused does not stay in the field', async () => {
    const screen = await render(dialog(keptThree));
    const keep = screen.getByRole('textbox', { name: 'Keep' });

    await keep.fill('7');
    await screen.rerender(dialog({ ...keptThree, keep: 4 }));

    await expect.element(screen.getByRole('textbox', { name: 'Keep' })).toHaveValue('4');
  });
});
