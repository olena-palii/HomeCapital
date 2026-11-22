import { ArrowLeftRight, Landmark, Menu } from 'lucide-react';
import { BorderedIconButton, IconButton, Select } from '../components/base';
import { SyncIndicator } from './SyncIndicator';
import type { Selection } from './useSelection';

export type HeaderProps = {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  /** The year and currency shown on the right. */
  selection: Selection;
  /** Opens Data → Currencies, from the sync indicator. */
  onOpenCurrencies: () => void;
};

/** The header of user-interface.md 3.2: the sidebar toggle and the app title, the year and the currency. */
export function Header({ sidebarOpen, onToggleSidebar, selection, onOpenCurrencies }: HeaderProps) {
  const { ready, currencies, currency, setCurrency, sync, converted, setConverted } = selection;
  return (
    // A container, so the title and the sync indicator give up their room as the window narrows.
    <header className="@container flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface pr-6 pl-3">
      <IconButton icon={Menu} label={sidebarOpen ? 'Hide menu' : 'Show menu'} onClick={onToggleSidebar} />
      {/* Below 600px of header the title gives its room to the controls, rather than wrapping. */}
      <span className="font-heading hidden items-center gap-1.5 tracking-tight whitespace-nowrap text-heading @min-[37.5rem]:inline-flex">
        <span>Grand</span> <Landmark className="size-4.5 text-primary" strokeWidth={1.9} aria-hidden />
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
      </div>
    </header>
  );
}

/** The year filter of user-interface.md 3.4: one dropdown, or two separated by "vs" on comparison pages. */
function YearFilter({ selection: { ready, years, year, setYear } }: { selection: Selection }) {
  if (!ready)
    return (
      <Select aria-label="Year" disabled value={undefined} onChange={() => {}} options={[]} className="shrink-0" />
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
    return (
      <>
        {pick('Year A', year.a, (a) => setYear({ ...year, a }))}
        <span className="font-body text-text-muted">vs</span>
        {pick('Year B', year.b, (b) => setYear({ ...year, b }))}
      </>
    );
  if (year?.type === 'data')
    return (
      <Select
        aria-label="Year"
        value={String(year.year)}
        onChange={(v) => setYear({ type: 'data', year: v === 'all' ? 'all' : Number(v) })}
        options={[{ value: 'all', label: 'All' }, ...options]}
        // Never narrower than its longest year, so the chosen year is never cut.
        className="shrink-0"
      />
    );
  return pick('Year', year?.year, (y) => setYear({ type: 'report', year: y }));
}
