import { useState } from 'react';
import { DatabaseBackup, Monitor, Moon, Palette, SlidersHorizontal, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Dialog, MenuItem, Select, Switch, ToggleGroup } from '../base';
import { chartPaletteOptions, darkThemes, lightThemes, themeModes } from '../../styles/theme';
import type { Appearance, ThemeMode } from '../../styles/theme';
import { BackupsPage } from './BackupsPage';
import type { BackupsProps } from './BackupsPage';
import { offersRule, storeOffersRule } from './offers';
import { SettingsGroup, SettingsRow } from './SettingsGroup';

export type SettingsDialogProps = {
  /** The appearance shown. */
  appearance: Appearance;
  /** Called with the whole appearance on every change, which shows at once. */
  onAppearanceChange: (appearance: Appearance) => void;
  /** The page Backups: the scheduled backups, which the holder of the dialog loads and changes. */
  backups: BackupsProps;
  /** The page the dialog opens on; the first one when not given. */
  initialPage?: SettingsPage;
  onClose: () => void;
};

export type SettingsPage = 'appearance' | 'general' | 'backups';

/** The pages of the settings, in the order of the menu. */
const pages: readonly { id: SettingsPage; label: string; icon: LucideIcon }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'backups', label: 'Backups', icon: DatabaseBackup },
];

const modeIcons: Record<ThemeMode, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };
const modeOptions = themeModes.map((mode) => ({ ...mode, icon: modeIcons[mode.value] }));
const lightChartOptions = chartPaletteOptions('light');
const darkChartOptions = chartPaletteOptions('dark');

/**
 * Application settings of [user-interface.md 3.5](../../../docs/design/user-interface.md#35-settings): a menu of
 * pages on the left, the page chosen on the right. A change applies at once, so the dialog has no buttons of its own.
 */
export function SettingsDialog({
  appearance,
  onAppearanceChange,
  backups,
  initialPage = 'appearance',
  onClose,
}: SettingsDialogProps) {
  const [page, setPage] = useState<SettingsPage>(initialPage);
  const change = (changed: Partial<Appearance>) => onAppearanceChange({ ...appearance, ...changed });
  // Kept on the computer at once, as the appearance is; Reconciliation reads it when it shows its toast.
  const [ruleOffer, setRuleOffer] = useState(offersRule);
  const changeRuleOffer = (on: boolean) => {
    storeOffersRule(on);
    setRuleOffer(on);
  };
  return (
    <Dialog title="Settings" size="wide" onClose={onClose}>
      <div className="flex h-120 min-h-0">
        <nav
          aria-label="Settings"
          className="w-44 shrink-0 overflow-y-auto border-r border-border bg-surface-muted py-3"
        >
          <ul>
            {pages.map(({ id, label, icon }) => (
              <li key={id}>
                <MenuItem icon={icon} label={label} current={id === page} onClick={() => setPage(id)} />
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-4">
          {page === 'backups' ? (
            <BackupsPage {...backups} />
          ) : page === 'general' ? (
            <SettingsGroup id="settings-offers" title="Offers">
              <SettingsRow label="Offer a rule after New record">
                <Switch aria-label="Offer a rule after New record" checked={ruleOffer} onChange={changeRuleOffer} />
              </SettingsRow>
            </SettingsGroup>
          ) : (
            <>
              <SettingsGroup id="settings-general" title="General">
                <SettingsRow label="Theme">
                  <ToggleGroup
                    type="single"
                    iconOnly
                    value={appearance.mode}
                    onChange={(mode) => change({ mode })}
                    options={modeOptions}
                  />
                </SettingsRow>
              </SettingsGroup>
              <SettingsGroup id="settings-light-theme" title="Light theme">
                <SettingsRow label="Theme">
                  <Select
                    aria-label="Theme"
                    value={appearance.light}
                    onChange={(light) => change({ light })}
                    options={lightThemes}
                  />
                </SettingsRow>
                <SettingsRow label="Chart colors">
                  <Select
                    aria-label="Chart colors"
                    value={appearance.lightCharts}
                    onChange={(lightCharts) => change({ lightCharts })}
                    options={lightChartOptions}
                  />
                </SettingsRow>
              </SettingsGroup>
              <SettingsGroup id="settings-dark-theme" title="Dark theme">
                <SettingsRow label="Theme">
                  <Select
                    aria-label="Theme"
                    value={appearance.dark}
                    onChange={(dark) => change({ dark })}
                    options={darkThemes}
                  />
                </SettingsRow>
                <SettingsRow label="Chart colors">
                  <Select
                    aria-label="Chart colors"
                    value={appearance.darkCharts}
                    onChange={(darkCharts) => change({ darkCharts })}
                    options={darkChartOptions}
                  />
                </SettingsRow>
              </SettingsGroup>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
