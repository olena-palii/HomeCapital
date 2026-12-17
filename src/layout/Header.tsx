import { useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Menu, Settings } from 'lucide-react';
import { BorderedIconButton, IconButton, Select } from '../components/base';
import { SettingsDialog } from '../components/settings';
import type { SettingsPage } from '../components/settings';
import { classes } from '../styles/classes';
import { useAppearance } from '../styles/useAppearance';
import { AppMark } from './AppMark';
import { SyncIndicator } from './SyncIndicator';
import { useBackupSettings } from './useBackupSettings';
import type { Selection } from './useSelection';
import { stepYearSelection } from './years';

export type HeaderProps = {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  /** The year and currency shown on the right. */
  selection: Selection;
  /** Opens Data → Currencies, from the sync indicator. */
  onOpenCurrencies: () => void;
  /** The page Settings are open on, or `null` while they are closed. */
  settings: SettingsPage | null;
  onSettingsChange: (page: SettingsPage | null) => void;
};

/** The header of user-interface.md 3.2: the sidebar toggle and the app title, the year, the currency, and the settings. */
export function Header({
  sidebarOpen,
  onToggleSidebar,
  selection,
  onOpenCurrencies,
  settings,
  onSettingsChange,
}: HeaderProps) {
  const { ready, currencies, currency, setCurrency, sync, converted, setConverted } = selection;
  // Held by the header, so the appearance shows and follows the system while Settings are closed too.
  const appearance = useAppearance();
  const isMac = window.api?.platform === 'darwin';
  return (
    // A container, so the title and the sync indicator give up their room as the window narrows.
    <header
      className={classes(
        '@container flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface pr-6',
        isMac ? 'pl-20 select-none [-webkit-app-region:drag] [&_button]:[-webkit-app-region:no-drag]' : 'pl-3',
      )}
    >
      <IconButton icon={Menu} label={sidebarOpen ? 'Hide menu' : 'Show menu'} onClick={onToggleSidebar} />
      {/* Below 600px of header the title gives its room to the controls, rather than wrapping. */}
      <span className="font-heading hidden items-center gap-1.5 tracking-tight whitespace-nowrap text-heading @min-[37.5rem]:inline-flex">
        <span>Grand</span> <AppMark className="size-4.5" />
        <span className="font-medium text-text-muted">Capital</span>
      </span>
      <div className="ml-auto flex items-center gap-3">
        <YearFilter selection={selection} />
        <Select
          aria-label="Currency"
          disabled={!ready}
          value={ready ? currency : undefined}
          onChange={setCurrency}
          // Never narrower than its longest code, so the chosen currency is never cut.
          className="shrink-0"
          options={currencies.map(({ code, disabled }) => ({
            value: code,
            label: code,
            disabled,
            hint: disabled ? `Exchange rates for ${code} are not downloaded yet.` : undefined,
          }))}
        />
        {/* Pressed: converted pages show amounts in the header's currency; not pressed: as entered. */}
        <BorderedIconButton
          icon={ArrowLeftRight}
          label={ready && currency ? `Convert to ${currency}` : 'Convert amounts'}
          disabled={!ready}
          pressed={converted}
          onClick={() => setConverted(!converted)}
        />
        <SyncIndicator status={sync} onOpen={onOpenCurrencies} />
        <IconButton icon={Settings} label="Settings" onClick={() => onSettingsChange('appearance')} />
      </div>
      {settings && <AppSettings page={settings} {...appearance} onClose={() => onSettingsChange(null)} />}
    </header>
  );
}

/** Settings of the app: the appearance, kept in the page, and the scheduled backups, kept by the main process. */
function AppSettings({
  page,
  appearance,
  setAppearance,
  onClose,
}: { page: SettingsPage; onClose: () => void } & ReturnType<typeof useAppearance>) {
  const backups = useBackupSettings();
  return (
    <SettingsDialog
      appearance={appearance}
      onAppearanceChange={setAppearance}
      backups={backups}
      initialPage={page}
      onClose={onClose}
    />
  );
}

/**
 * The year filter of user-interface.md 3.4: one dropdown, or two separated by "vs" on comparison pages, between the
 * arrows of the previous and the next year.
 */
function YearFilter({ selection: { ready, years, year, setYear } }: { selection: Selection }) {
  const yearList = useMemo(() => years.map((period) => period.year), [years]);

  // "[" and "]" step the year like the arrows do, by the place of the key, so they work in every keyboard layout.
  useEffect(() => {
    if (!year) return;
    const onKey = (event: KeyboardEvent) => {
      const step = event.code === 'BracketLeft' ? -1 : event.code === 'BracketRight' ? 1 : 0;
      if (step === 0 || event.defaultPrevented || keysTaken(event)) return;
      const next = stepYearSelection(year, step, yearList);
      if (next === year) return;
      event.preventDefault();
      setYear(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [year, yearList, setYear]);

  /** The dropdowns between the arrows; an arrow with no year to step to is disabled, so they never move. */
  const withArrows = (dropdown: ReactNode) => {
    const earlier = year && stepYearSelection(year, -1, yearList);
    const later = year && stepYearSelection(year, 1, yearList);
    return (
      <div className="flex shrink-0 items-center gap-1">
        <IconButton
          icon={ChevronLeft}
          label="Previous year"
          shortcut="["
          disabled={!earlier || earlier === year}
          onClick={() => earlier && setYear(earlier)}
        />
        {dropdown}
        <IconButton
          icon={ChevronRight}
          label="Next year"
          shortcut="]"
          disabled={!later || later === year}
          onClick={() => later && setYear(later)}
        />
      </div>
    );
  };

  if (!ready)
    return withArrows(
      <Select aria-label="Year" disabled value={undefined} onChange={() => {}} options={[]} className="shrink-0" />,
    );
  const options = [...years].reverse().map(({ year: y }) => ({ value: String(y), label: String(y) }));
  const pick = (label: string, value: number | undefined, onChange: (value: number) => void) => (
    <Select
      aria-label={label}
      value={value === undefined ? undefined : String(value)}
      onChange={(v) => onChange(Number(v))}
      options={options}
      className="shrink-0"
    />
  );

  if (year?.type === 'comparison')
    return withArrows(
      <div className="flex items-center gap-3">
        {pick('Year A', year.a, (a) => setYear({ ...year, a }))}
        <span className="font-body text-text-muted">vs</span>
        {pick('Year B', year.b, (b) => setYear({ ...year, b }))}
      </div>,
    );
  if (year?.type === 'data')
    return withArrows(
      <Select
        aria-label="Year"
        value={String(year.year)}
        onChange={(v) => setYear({ type: 'data', year: v === 'all' ? 'all' : Number(v) })}
        options={[{ value: 'all', label: 'All' }, ...options]}
        // Never narrower than its longest year, so the chosen year is never cut.
        className="shrink-0"
      />,
    );
  return withArrows(pick('Year', year?.year, (y) => setYear({ type: 'report', year: y })));
}

/** Whether a key belongs to something else: a system shortcut, a field being typed in, a dialog, or an open list. */
function keysTaken(event: KeyboardEvent): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return true;
  if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return true;
  const { target } = event;
  return target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]');
}
