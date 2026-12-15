import { useState } from 'react';
import type { ReactNode } from 'react';
import { Monitor, Moon, Palette, SlidersHorizontal, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Dialog, MenuItem, Select, Switch, ToggleGroup } from '../base';
import { chartPaletteOptions, darkThemes, lightThemes, themeModes } from '../../styles/theme';
import type { Appearance, ThemeMode } from '../../styles/theme';
import { offersRule, storeOffersRule } from './offers';

export type SettingsDialogProps = {
  /** The appearance shown. */
  appearance: Appearance;
  /** Called with the whole appearance on every change, which shows at once. */
  onAppearanceChange: (appearance: Appearance) => void;
  onClose: () => void;
};

type SettingsPage = 'appearance' | 'general';

/** The pages of the settings, in the order of the menu. */
const pages: readonly { id: SettingsPage; label: string; icon: LucideIcon }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'general', label: 'General', icon: SlidersHorizontal },
];

const modeIcons: Record<ThemeMode, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };
const modeOptions = themeModes.map((mode) => ({ ...mode, icon: modeIcons[mode.value] }));
const lightChartOptions = chartPaletteOptions('light');
const darkChartOptions = chartPaletteOptions('dark');

/**
 * Application settings of [user-interface.md 3.5](../../../docs/design/user-interface.md#35-settings): a menu of
 * pages on the left, the page chosen on the right. A change applies at once, so the dialog has no buttons of its own.
 */
export function SettingsDialog({ appearance, onAppearanceChange, onClose }: SettingsDialogProps) {
  const [page, setPage] = useState<SettingsPage>('appearance');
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
          {page === 'general' ? (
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

/** A named group of settings: its title, then its rows in one bordered block. */
function SettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="font-label text-heading">
        {title}
      </h3>
      <div className="divide-y divide-border rounded-lg border border-border bg-surface-muted">{children}</div>
    </section>
  );
}

/** One setting of a group: its name on the left, its control on the right. */
function SettingsRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    // A group, so a control without a name of its own, such as the buttons of Theme, is named by its row.
    <div role="group" aria-label={label} className="flex min-h-13 items-center justify-between gap-4 px-4 py-2">
      <span aria-hidden className="font-body text-text">
        {label}
      </span>
      {children}
    </div>
  );
}
