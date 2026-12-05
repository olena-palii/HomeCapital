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
    /** The search sent to the page; the field shows what is typed at once. */
    search: string;
    /** Called 300 ms after the last keystroke, at once on clear. */
    onSearchChange: (search: string) => void;
    /** The Columns dropdown; without it, no dropdown. */
    columns?: {
      /** The same columns as the table's; options are their ids and headers. */
      all: Column<TRow>[];
      /** Ids of the columns not shown, the same list as `DataTable.hidden`. */
      hidden: string[];
      onChange: (hidden: string[]) => void;
      /** Rows above the columns that set them all, such as Columns with data. */
      presets?: readonly MultiSelectPreset[];
      /**
       * The ids of the columns the page opens without, and how to show its columns again. With them the trigger
       * names the default choice Default columns, and an X in it resets any other.
       */
      defaults?: { hidden: string[]; onReset: () => void };
      /** While Columns with data is on, the trigger names it so. */
      withData?: boolean;
    };
    /** The Filters button and the filter panel; without it, neither. */
    filters?: {
      /** The groups of the panel, usually `FilterGroup`s. */
      content: ReactNode;
      /** True while any filter differs from its default: the dot on Filters and the Reset link. */
      changed: boolean;
      onReset: () => void;
      /** Whether the filter panel starts open on mount. */
      initialOpen?: boolean;
    };
    /** The page's own controls on the right, such as Sync rates. */
    actions?: ReactNode;
  };
  /** The selection bar; without it, the toolbar is always shown. */
  selectionToolbar?: {
    /** The same selection and total as the table's. */
    selection: Selection;
    total: number;
    onChange: (selection: Selection) => void;
    /** On the right, such as Update and Delete. */
    actions?: ReactNode;
  };
};

/**
 * Toolbar of a data page ([user-interface.md 4.1](../../../docs/design/user-interface.md#toolbar)): Filters, Columns,
 * and Search with the filter panel under them, or the selection bar in their place while rows are selected.
 */
export function DataToolbar<TRow>({ toolbar, selectionToolbar }: DataToolbarProps<TRow>) {
  const { columns, filters, actions } = toolbar;
  const [open, setOpen] = useState(Boolean(filters?.initialOpen));
  const panelId = useId();
  const count = selectionToolbar ? selectedCount(selectionToolbar.selection, selectionToolbar.total) : 0;
  const row = useRef<HTMLDivElement>(null);
  // Clear selection takes itself away with the selection bar; its focus goes to the toolbar in its place.
  const focusToolbar = useRef(false);
  useEffect(() => {
    if (count > 0 || !focusToolbar.current) return;
    focusToolbar.current = false;
    row.current?.querySelector<HTMLElement>('button, input')?.focus();
  }, [count]);

  const selecting = selectionToolbar !== undefined && count > 0;
  const clear = () => {
    focusToolbar.current = true;
    selectionToolbar?.onChange(noSelection);
  };
  // Close takes itself away with the panel; its focus goes to the row above.
  const close = () => {
    setOpen(false);
    row.current?.querySelector<HTMLElement>('button, input')?.focus();
  };
  return (
    <div className="flex flex-col gap-3">
      {/* The toolbar, or the selection bar in its place; one row as high as its fields, whatever it holds. */}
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
            {/* Search alone gives up room in a narrow row, down to its icon and placeholder. */}
            <SearchField value={toolbar.search} onChange={toolbar.onSearchChange} className="min-w-28" />
            {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
        )}
      </div>
      {/* It stays while rows are selected, so the table does not move; only its filters stop reacting. */}
      {filters && open && (
        <FilterPanel
          id={panelId}
          changed={filters.changed}
          onReset={filters.onReset}
          onClose={close}
          disabled={selecting}
        >
          {filters.content}
        </FilterPanel>
      )}
    </div>
  );
}

/** Filters: shows or hides the panel, with a dot while a filter differs from its default. */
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
        {/* The filters differ from their defaults, even while the panel is collapsed. */}
        {changed && <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-accent" />}
      </span>
      Filters
      <Chevron className="size-4" aria-hidden />
    </Button>
  );
}

/** The Columns dropdown: a ticked column is shown; the page keeps the unticked ones, as the table takes them. */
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
  // Columns with data first, then Default columns; otherwise what is chosen, as any multi-select names it.
  const text = withData ? 'Columns with data' : isDefault ? 'Default columns' : undefined;
  return (
    <MultiSelect
      label={defaults && { text, labels: ['Default columns', ...(presets ? ['Columns with data'] : [])] }}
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
