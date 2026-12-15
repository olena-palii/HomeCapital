import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { SquarePen, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';
import { Button, CloseButton, CutText, TextButton } from '../base';

/**
 * One value of the record: the header of its column and the cell as the table shows it. A `longText` value, such as a
 * description, that does not fit right of its name stands under it, on as many lines as it needs, instead of being cut.
 */
export type Detail = { label: string; value: ReactNode; longText?: boolean };

/** A line between two groups of values, such as the two sides of a transfer. */
export type DetailDivider = { divider: true };

/** A button of the record's own between Edit and Delete: "Link" of a transfer with one side. */
export type DetailsAction = { label: string; icon: LucideIcon; onClick: () => void };

/** Records that point at the record, as a link to them: "13 balances (UAH, USD)". */
export type RelationLink = { key: string; label: string; onOpen: () => void };

/** A section of the panel that belongs to one kind of record: its lines, and how to edit them. */
export type DetailsSection = {
  /** Heading of the section and text of its button: "Taxes". */
  title: string;
  /** Shown while the section has no lines: "No taxes". */
  emptyText: string;
  /** The lines; `undefined` while they load, when nothing is shown under the heading. */
  lines?: Detail[];
  /** Opens the dialog that edits the lines. */
  onEdit: () => void;
};

/** A value an import wrote, as the page names and shows it: before and after; no before when it set an empty value. */
export type HistoryChange = { field: string; before: string | null; after: string };

/** One write of the record, such as an import that changed a transaction, or a record made of it. */
export type HistoryEntry = {
  /** Unique among the entries. */
  key: string;
  /** What wrote the record, such as the name of the file, or the record made: "Expense · Groceries". */
  title: string;
  /** When, as the page shows it. */
  time: string;
  /** What it did, such as "Changed" or "Created · Automatic · Rule: Groceries". */
  operation: string;
  /** The values it wrote; none for a record it created. */
  changes: HistoryChange[];
};

export type DetailsPanelProps = {
  /** Such as "Account Details". */
  title: string;
  /** What stands after the title, such as the status badge of the record. */
  badge?: ReactNode;
  /** The values, in order; a divider draws a line between two groups of them. */
  details: (Detail | DetailDivider)[];
  /**
   * The related records; `undefined` while they load, when nothing is shown under the heading; `null` for a record
   * nothing can point at, which has no Related Records at all.
   */
  relations?: RelationLink[] | null;
  /**
   * A section of the record's own under Related Records, such as the taxes of a category, and the button that edits
   * it between Edit and Delete.
   */
  section?: DetailsSection;
  /** A button of the record's own between Edit and Delete, for a record without such a section. */
  action?: DetailsAction;
  /** Custom action buttons in the action bar, such as New record and Ignore/Restore. */
  actions?: ReactNode;
  /** The writes of the record, newest first, in the last section; no section without any. */
  history?: HistoryEntry[];
  /** Sections of the record's own before History, drawn by the page: the fees of a record. */
  children?: ReactNode;
  /** Keeps the panel unseen while its sections load ([usePanelReveal](./panelLoad.ts)). */
  waiting?: boolean;
  /** Opens the Edit dialog of the record; without it, no Edit button. */
  onEdit?: () => void;
  /** Asks to delete the record; without it, no Delete button. */
  onDelete?: () => void;
  onClose: () => void;
};

/** Something that takes Esc for itself is open: a dialog, a menu, or the list of a dropdown. */
const overlaySelector = '[role="dialog"], [role="menu"], [role="listbox"]';

/**
 * Details panel of a record ([user-interface.md 4.1](../../../docs/design/user-interface.md#details-panel)): lies
 * over the right side of the working area, from the header to the bottom of the window, and shows the values of the
 * record and the records that point at it.
 */
export function DetailsPanel({
  title,
  badge,
  details,
  relations,
  section,
  action,
  actions,
  history,
  children,
  waiting = false,
  onEdit,
  onDelete,
  onClose,
}: DetailsPanelProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector(overlaySelector)) return;
      // The panel of a page kept in memory behind another page stays as it is.
      if (!ref.current?.closest('[inert]')) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside
      ref={ref}
      aria-label={title}
      // Under the 56px header; above the sticky cells of the table, under dialogs and lists.
      className={classes(
        'fixed top-14 right-0 bottom-0 z-30 flex w-(--details-width) flex-col border-l border-border bg-surface-elevated shadow-lg',
        waiting && 'invisible',
      )}
    >
      <div className="flex items-center justify-between gap-2 px-5 py-4">
        <span className="flex min-w-0 items-center gap-2">
          <h2 className="font-heading min-w-0 truncate text-text">{title}</h2>
          {badge}
        </span>
        <CloseButton onClick={onClose} />
      </div>
      <div className="border-t border-border" />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-col gap-5 p-5">
          {/* The names in a column as wide as the longest one, the values in the rest: no value runs under a name. */}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
            {details.map((detail, index) =>
              'divider' in detail ? (
                <div key={`divider-${index}`} role="separator" className="col-span-2 border-t border-border" />
              ) : (
                <DetailRow key={detail.label} detail={detail} />
              ),
            )}
          </dl>
          {(onEdit || onDelete || section || action || actions) && (
            <div className="flex flex-wrap gap-2">
              {actions}
              {onEdit && (
                <Button variant="secondary" icon={SquarePen} onClick={onEdit}>
                  Edit
                </Button>
              )}
              {section && (
                <Button variant="secondary" icon={SquarePen} onClick={section.onEdit}>
                  {section.title}
                </Button>
              )}
              {action && (
                <Button variant="secondary" icon={action.icon} onClick={action.onClick}>
                  {action.label}
                </Button>
              )}
              {onDelete && (
                <Button variant="danger" icon={Trash2} onClick={onDelete}>
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
        {relations !== null && (
          // The line runs the whole width of the panel, as the one under the title.
          <section aria-label="Related Records" className="flex flex-col gap-2 border-t border-border p-5">
            <h3 className="font-overline text-text-muted uppercase">Related Records</h3>
            {relations && relations.length === 0 && <p className="text-text-faint">No relations</p>}
            {relations?.map((relation) => (
              <TextButton key={relation.key} className="self-start text-left" onClick={relation.onOpen}>
                {relation.label}
              </TextButton>
            ))}
          </section>
        )}
        {section && (
          <section aria-label={section.title} className="flex flex-col gap-2 border-t border-border p-5">
            <h3 className="font-overline text-text-muted uppercase">{section.title}</h3>
            {section.lines?.length === 0 && <p className="text-text-faint">{section.emptyText}</p>}
            {section.lines && section.lines.length > 0 && (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
                {section.lines.map((line) => (
                  <DetailRow key={line.label} detail={line} />
                ))}
              </dl>
            )}
          </section>
        )}
        {children}
        {history && history.length > 0 && <HistorySection entries={history} />}
      </div>
    </aside>
  );
}

/** The writes of the record, newest first: each with what wrote it, when, what it did, and the values it wrote. */
function HistorySection({ entries }: { entries: HistoryEntry[] }) {
  return (
    <section aria-label="History" className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">History</h3>
      <ul className="flex flex-col gap-3">
        {entries.map((entry) => (
          <li key={entry.key} className="flex flex-col gap-0.5">
            <span className="flex min-w-0 items-baseline justify-between gap-2">
              <span data-part className="truncate text-text">
                {entry.title}
              </span>
              <span data-part className="font-numeric font-caption whitespace-nowrap text-text-muted">
                {entry.time}
              </span>
            </span>
            <span data-part className="font-caption text-text-muted">
              {entry.operation}
            </span>
            {entry.changes.length > 0 && (
              <ul className="flex flex-col">
                {entry.changes.map((change) => (
                  <li key={change.field} className="font-caption break-words text-text">
                    {change.before === null
                      ? `${change.field} => ${change.after}`
                      : `${change.field}: ${change.before} => ${change.after}`}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A value of the panel: its name, and the value on one line, cut where its place ends. */
function DetailRow({ detail }: { detail: Detail }) {
  if (detail.longText) return <LongTextRow detail={detail} />;
  return (
    <div className="contents">
      <dt className="text-text-muted">{detail.label}</dt>
      <dd className="flex min-w-0 items-center justify-end text-right text-text">
        <CutText>{detail.value}</CutText>
      </dd>
    </div>
  );
}

/**
 * A long text: right of its name while it fits there on one line; otherwise under its name, across the whole width
 * of the panel, on as many lines as it needs.
 */
function LongTextRow({ detail }: { detail: Detail }) {
  // The line right of the name, in both layouts: it shows the text while it fits, and only measures it otherwise.
  const ref = useRef<HTMLElement>(null);
  const [stacked, setStacked] = useState(false);
  // Measured after every render, as the text changes with its record, and when the panel changes its width.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () =>
      setStacked(element.scrollWidth > element.clientWidth || (element.textContent ?? '').includes('\n'));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });
  return (
    <div className="contents">
      <dt className="text-text-muted">{detail.label}</dt>
      <dd
        ref={ref}
        aria-hidden={stacked || undefined}
        className={classes('min-w-0 truncate text-right text-text', stacked && 'invisible')}
      >
        {detail.value}
      </dd>
      {stacked && (
        // Close under its name, nearer than the next value.
        <dd className="col-span-2 -mt-2 break-words whitespace-pre-line text-text">{detail.value}</dd>
      )}
    </div>
  );
}
