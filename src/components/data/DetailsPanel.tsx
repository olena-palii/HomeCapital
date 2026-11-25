import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { SquarePen, Trash2 } from 'lucide-react';
import { Button, CloseButton, TextButton, Tooltip } from '../base';

/** One value of the record: the header of its column and the cell as the table shows it. */
export type Detail = { label: string; value: ReactNode };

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

export type DetailsPanelProps = {
  /** Such as "Account Details". */
  title: string;
  details: Detail[];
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
  /** Opens the Edit dialog of the record; without it, no Edit button. */
  onEdit?: () => void;
  /** Asks to delete the record; without it, no Delete button. */
  onDelete?: () => void;
  onClose: () => void;
};

/**
 * A value of the panel: on one line, cut with "..." where the panel ends, and then shown whole as text in a tooltip.
 */
function DetailValue({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  // The whole text of a value that is cut; none while it fits.
  const [whole, setWhole] = useState<string | null>(null);
  // Measured after every render, as the value changes with the record, and when the panel changes its size.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWhole(element.scrollWidth > element.clientWidth ? element.textContent : null);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });
  return (
    <Tooltip content={whole} disabled={whole === null}>
      <span ref={ref} className="min-w-0 truncate">
        {children}
      </span>
    </Tooltip>
  );
}

/** Something that takes Esc for itself is open: a dialog, a menu, or the list of a dropdown. */
const overlaySelector = '[role="dialog"], [role="menu"], [role="listbox"]';

/**
 * Details panel of a record ([user-interface.md 4.1](../../../docs/design/user-interface.md#details-panel)): lies
 * over the right side of the working area, from the header to the bottom of the window, and shows the values of the
 * record and the records that point at it.
 */
export function DetailsPanel({ title, details, relations, section, onEdit, onDelete, onClose }: DetailsPanelProps) {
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
      className="fixed top-14 right-0 bottom-0 z-30 flex w-(--details-width) flex-col border-l border-border bg-surface shadow-lg"
    >
      <div className="flex items-center justify-between gap-2 px-5 py-4">
        <h2 className="font-heading min-w-0 truncate text-text">{title}</h2>
        <CloseButton onClick={onClose} />
      </div>
      <div className="border-t border-border" />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-col gap-5 p-5">
          {/* The names in a column as wide as the longest one, the values in the rest: no value runs under a name. */}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
            {details.map((detail) => (
              <div key={detail.label} className="contents">
                <dt className="text-text-muted">{detail.label}</dt>
                <dd className="flex min-w-0 items-center justify-end text-right text-text">
                  <DetailValue>{detail.value}</DetailValue>
                </dd>
              </div>
            ))}
          </dl>
          {(onEdit || onDelete || section) && (
            <div className="flex flex-wrap gap-2">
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
                  <div key={line.label} className="contents">
                    <dt className="text-text-muted">{line.label}</dt>
                    <dd className="flex min-w-0 items-center justify-end text-right text-text">
                      <DetailValue>{line.value}</DetailValue>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
