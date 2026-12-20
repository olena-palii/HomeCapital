import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp, Filter } from 'lucide-react';
import { Button, MultiSelect, SearchField } from '../base';
import type { MultiSelectPreset } from '../base';
import type { Column, Selection } from './types';
import { FilterPanel } from './FilterPanel';
import { SelectionBar } from './SelectionBar';
import { noSelection, selectedCount } from './selection';

export type DataToolbarProps<TRow> = {
  toolbar: {
    search: string;
    onSearchChange: (search: string) => void;
    columns?: {
      all: Column<TRow>[];
      hidden: string[];
      onChange: (hidden: string[]) => void;
      presets?: readonly MultiSelectPreset[];
      defaults?: { hidden: string[]; onReset: () => void };
      withData?: boolean;
    };
    filters?: {
      content: ReactNode;
      changed: boolean;
      onReset: () => void;
      initialOpen?: boolean;
    };
    actions?: ReactNode;
  };
  selectionToolbar?: {
    selection: Selection;
    total: number;
    onChange: (selection: Selection) => void;
    actions?: ReactNode;
  };
};

export function DataToolbar<TRow>({ toolbar, selectionToolbar }: DataToolbarProps<TRow>) {
  const { columns, filters, actions } = toolbar;
  const [open, setOpen] = useState(Boolean(filters?.initialOpen));
  const panelId = useId();
  const count = selectionToolbar ? selectedCount(selectionToolbar.selection, selectionToolbar.total) : 0;
  const row = useRef<HTMLDivElement>(null);
  const focusFirstControlOfRow = () => row.current?.querySelector<HTMLElement>('button, input')?.focus();
  const focusToolbarOnceSelectionBarIsGone = useRef(false);
  useEffect(() => {
    if (count > 0 || !focusToolbarOnceSelectionBarIsGone.current) return;
    focusToolbarOnceSelectionBarIsGone.current = false;
    focusFirstControlOfRow();
  }, [count]);

  const selecting = selectionToolbar !== undefined && count > 0;
  const clear = () => {
    focusToolbarOnceSelectionBarIsGone.current = true;
    selectionToolbar?.onChange(noSelection);
  };
  const closeAndFocusRowAbove = () => {
    setOpen(false);
    focusFirstControlOfRow();
  };
  return (
    <div className="flex flex-col gap-3">
      <div ref={row}>
        {selecting ? (
          <SelectionBar
            count={count}
            all={selectionToolbar.selection.all && selectionToolbar.selection.except.length === 0}
            onClear={clear}
            actions={selectionToolbar.actions}
          />
        ) : (
          <div className="flex h-8.5 items-center gap-2">
            {filters && (
              <FiltersButton open={open} changed={filters.changed} panelId={panelId} onClick={() => setOpen(!open)} />
            )}
            {columns && <ColumnsSelect {...columns} />}
            <SearchField value={toolbar.search} onChange={toolbar.onSearchChange} className="min-w-28" />
            {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
        )}
      </div>
      {filters && open && (
        <FilterPanel
          id={panelId}
          changed={filters.changed}
          onReset={filters.onReset}
          onClose={closeAndFocusRowAbove}
          disabled={selecting}
        >
          {filters.content}
        </FilterPanel>
      )}
    </div>
  );
}

function FiltersButton({
  open,
  changed,
  panelId,
  onClick,
}: {
  open: boolean;
  changed: boolean;
  panelId: string;
  onClick: () => void;
}) {
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <Button
      variant="secondary"
      toolbar
      className="shrink-0"
      aria-label={changed ? 'Filters, changed' : undefined}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={onClick}
    >
      <span className="relative">
        <Filter className="size-4" aria-hidden />
        {changed && <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-accent" />}
      </span>
      Filters
      <Chevron className="size-4" aria-hidden />
    </Button>
  );
}

function ColumnsSelect<TRow>({
  all,
  hidden,
  onChange,
  presets,
  defaults,
  withData,
}: NonNullable<DataToolbarProps<TRow>['toolbar']['columns']>) {
  const ids = all.map((column) => column.id);
  const isDefault =
    defaults !== undefined &&
    hidden.length === defaults.hidden.length &&
    defaults.hidden.every((id) => hidden.includes(id));
  const presetName = withData ? 'Columns with data' : isDefault ? 'Default columns' : undefined;
  return (
    <MultiSelect
      label={defaults && { text: presetName, labels: ['Default columns', ...(presets ? ['Columns with data'] : [])] }}
      clear={
        defaults && {
          label: 'Reset to default columns',
          onClear: isDefault && !withData ? undefined : defaults.onReset,
        }
      }
      value={ids.filter((id) => !hidden.includes(id))}
      onChange={(shown) => onChange(ids.filter((id) => !shown.includes(id)))}
      options={all.map((column) => ({ value: column.id, label: column.header }))}
      placeholder="Columns"
      allLabel="All columns"
      presets={presets}
      className="shrink-0"
    />
  );
}
