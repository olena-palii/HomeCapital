import { useState } from 'react';
import { Bot, DatabaseBackup, Landmark, Monitor, Moon, Palette, SlidersHorizontal, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Dialog, MenuItem, Select, Switch, ToggleGroup } from '../base';
import { chartPaletteOptions, darkThemes, lightThemes, themeModes } from '../../styles/theme';
import type { Appearance, ThemeMode } from '../../styles/theme';
import { BackupsPage } from './BackupsPage';
import type { BackupsProps } from './BackupsPage';
import { BankConnectionsPage } from './BankConnectionsPage';
import type { BankConnectionsProps } from './BankConnectionsPage';
import { ClaudeMcpPage } from './ClaudeMcpPage';
import type { ClaudeMcpProps } from './ClaudeMcpPage';
import { offersRule, storeOffersRule } from './offers';
import { SettingsGroup, SettingsRow } from './SettingsGroup';
import { UpdatesGroup } from './UpdatesGroup';
import type { UpdatesProps } from './UpdatesGroup';

export type SettingsDialogProps = {
  appearance: Appearance;
  onAppearanceChange: (appearance: Appearance) => void;
  backups: BackupsProps;
  banks: BankConnectionsProps;
  claude: ClaudeMcpProps;
  updates: UpdatesProps;
  initialPage?: SettingsPage;
  onClose: () => void;
};

export type SettingsPage = 'appearance' | 'general' | 'backups' | 'banks' | 'claude';

const pages: readonly { id: SettingsPage; label: string; icon: LucideIcon }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'backups', label: 'Backups', icon: DatabaseBackup },
  { id: 'banks', label: 'Bank API', icon: Landmark },
  { id: 'claude', label: 'Claude MCP', icon: Bot },
];

const modeIcons: Record<ThemeMode, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };
const modeOptions = themeModes.map((mode) => ({ ...mode, icon: modeIcons[mode.value] }));
const lightChartOptions = chartPaletteOptions('light');
const darkChartOptions = chartPaletteOptions('dark');

export function SettingsDialog({
  appearance,
  onAppearanceChange,
  backups,
  banks,
  claude,
  updates,
  initialPage = 'appearance',
  onClose,
}: SettingsDialogProps) {
  const [page, setPage] = useState<SettingsPage>(initialPage);
  const change = (changed: Partial<Appearance>) => onAppearanceChange({ ...appearance, ...changed });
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
          ) : page === 'banks' ? (
            <BankConnectionsPage {...banks} />
          ) : page === 'claude' ? (
            <ClaudeMcpPage {...claude} />
          ) : page === 'general' ? (
            <>
              <UpdatesGroup {...updates} />
              <SettingsGroup id="settings-offers" title="Offers">
                <SettingsRow label="Offer a rule after New record">
                  <Switch aria-label="Offer a rule after New record" checked={ruleOffer} onChange={changeRuleOffer} />
                </SettingsRow>
              </SettingsGroup>
            </>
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
