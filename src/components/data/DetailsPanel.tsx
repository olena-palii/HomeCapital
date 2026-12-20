import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { SquarePen, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';
import { Button, CloseButton, CutText, TextButton } from '../base';

export type Detail = { label: string; value: ReactNode; longText?: boolean };

export type DetailDivider = { divider: true };

export type DetailsAction = { label: string; icon: LucideIcon; onClick: () => void };

export type RelationLink = { key: string; label: string; onOpen: () => void };

export type DetailsSection = {
  title: string;
  emptyText: string;
  lines?: Detail[];
  onEdit: () => void;
};

export type HistoryChange = { field: string; before: string | null; after: string };

export type HistoryEntry = {
  key: string;
  title: string;
  time: string;
  operation: string;
  changes: HistoryChange[];
};

export type DetailsPanelProps = {
  title: string;
  badge?: ReactNode;
  details: (Detail | DetailDivider)[];
  relations?: RelationLink[] | null;
  section?: DetailsSection;
  action?: DetailsAction;
  actions?: ReactNode;
  history?: HistoryEntry[];
  children?: ReactNode;
  waiting?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onClose: () => void;
};

const takesEscForItselfSelector = '[role="dialog"], [role="menu"], [role="listbox"]';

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
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector(takesEscForItselfSelector)) return;
      const keptBehindAnotherPage = ref.current?.closest('[inert]');
      if (!keptBehindAnotherPage) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside
      ref={ref}
      aria-label={title}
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

function LongTextRow({ detail }: { detail: Detail }) {
  const lineRightOfName = useRef<HTMLElement>(null);
  const [stacked, setStacked] = useState(false);
  useLayoutEffect(() => {
    const element = lineRightOfName.current;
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
        ref={lineRightOfName}
        aria-hidden={stacked || undefined}
        className={classes('min-w-0 truncate text-right text-text', stacked && 'invisible')}
      >
        {detail.value}
      </dd>
      {stacked && <dd className="col-span-2 -mt-2 break-words whitespace-pre-line text-text">{detail.value}</dd>}
    </div>
  );
}
