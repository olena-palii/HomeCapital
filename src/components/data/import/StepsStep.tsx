import { ChevronDown, ChevronRight, CircleAlert, Download, Plus, SquarePen, Trash2 } from 'lucide-react';
import { agree, countOf, formatNumber } from '../../../format/formatters';
import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { classes } from '../../../styles/classes';
import {
  Button,
  CutText,
  EmptyState,
  ExpandedRow,
  expandableRowClass,
  MessageBox,
  RowIconButton,
  Tooltip,
} from '../../base';
import type { StepRows } from '../../../csv';
import type { StepAccount, StepDetails } from './formatSteps';
import type { WizardField } from './MapStep';
import { PreviewTable } from './PreviewTable';
import { StepPreview } from './StepPreview';
import type { PreviewAmounts } from './StepPreview';

export type StepsStepProps = StepListProps & {
  /** The rows no step takes, header first; none without a file. */
  untaken?: string[][];
  /** Saves the rows no step takes, from beside the heading of their preview; without it there is no Download. */
  onDownload?: () => void;
  /** Next was clicked with no step: the message to add one is an error then, not a warning. */
  checked: boolean;
  /** Why Next could not go on though there are steps, such as no step taking a row, a line each. */
  issues?: string[];
};

/**
 * The Steps step of the statement wizard and of the format editor: the steps list, with a warning while there is no
 * step, which Next turns into an error; then the preview of the rows no step takes.
 */
export function StepsStep({ untaken, onDownload, checked, issues = [], ...list }: StepsStepProps) {
  return (
    <div className="flex flex-col gap-4">
      {list.steps.length === 0 && <MessageBox kind={checked ? 'error' : 'warning'}>Add at least one step</MessageBox>}
      <StepList {...list} />
      {issues.length > 0 && (
        <MessageBox kind="error">
          {issues.map((issue) => (
            <p key={issue}>{issue}</p>
          ))}
        </MessageBox>
      )}
      {untaken && <UnmatchedRows rows={untaken} onDownload={onDownload} />}
    </div>
  );
}

export type StepListProps = {
  /** The steps, each with the rows it takes and how many of them another step takes too; none without a file. */
  steps: {
    name: string;
    rows?: number;
    overlap?: number;
    /** The groups of fields the step gives none of, such as `account`: a warning mark after its name. */
    missing?: string[];
    /** The account its rows get; none when they get no account. */
    account?: StepAccount;
    /** What it holds, shown under its row while the row is open. */
    details?: StepDetails;
  }[];
  /** The column Account, between Step and Rows: the account the rows of each step get. */
  accountColumn?: boolean;
  /** The name of the step open at first. For the gallery. */
  defaultOpen?: string;
  /** Opens the step at this place. */
  onEdit: (index: number) => void;
  /** Removes the step at this place. */
  onDelete: (index: number) => void;
  /** Opens a new step with nothing mapped. */
  onAdd: () => void;
};

/**
 * The steps of a format as the Steps screen of the statement wizard and the format editor show them: the rows each
 * takes and how many of them another step takes too, and Add step; with no step the empty state of a table.
 */
export function StepList({ steps, accountColumn = false, defaultOpen, onEdit, onDelete, onAdd }: StepListProps) {
  // The step whose details show under its row: one at a time, as the breakdown tables of the reports.
  const [open, setOpen] = useState<string | null>(defaultOpen ?? null);
  const columnCount = accountColumn ? 6 : 5;
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-md border border-border">
        <table aria-label="Steps" className="w-full border-collapse">
          <thead className="bg-surface-muted">
            <tr>
              <th className="w-8 py-2 pl-3">
                <span className="sr-only">Open</span>
              </th>
              <th className="font-overline px-3 py-2 text-left text-text-secondary">Step</th>
              {accountColumn && <th className="font-overline px-3 py-2 text-left text-text-secondary">Account</th>}
              <th className="font-overline px-3 py-2 text-right text-text-secondary">Rows</th>
              <th className="font-overline px-3 py-2 text-right text-text-secondary">In other steps</th>
              <th className="px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {steps.length === 0 && (
              <tr className="border-t border-border">
                <td colSpan={columnCount} className="py-8">
                  <EmptyState text="No steps yet" />
                </td>
              </tr>
            )}
            {steps.map((step, index) => {
              const isOpen = open === step.name && step.details !== undefined;
              const toggle = () => setOpen(isOpen ? null : step.name);
              return (
                <Fragment key={step.name}>
                  <tr
                    data-row-key={step.name}
                    tabIndex={step.details ? 0 : undefined}
                    aria-expanded={step.details ? isOpen : undefined}
                    className={classes(
                      'border-t border-border',
                      expandableRowClass(isOpen, step.details !== undefined),
                    )}
                    onClick={step.details ? toggle : undefined}
                    onKeyDown={(event) => {
                      if (step.details && event.key === 'Enter' && event.target === event.currentTarget) toggle();
                    }}
                  >
                    <td data-column="toggle" className="w-8 py-2 pl-3">
                      {step.details &&
                        (isOpen ? (
                          <ChevronDown className="size-4 text-text-muted" aria-hidden />
                        ) : (
                          <ChevronRight className="size-4 text-text-muted" aria-hidden />
                        ))}
                    </td>
                    <td className="font-body px-3 py-2 text-text">
                      <span className="inline-flex items-center gap-1.5">
                        {step.name}
                        {step.missing && step.missing.length > 0 && (
                          <Tooltip content={`Maps no ${step.missing.join(', ')}`}>
                            <CircleAlert
                              role="img"
                              aria-label={`Maps no ${step.missing.join(', ')}`}
                              className="size-4 shrink-0 text-danger"
                            />
                          </Tooltip>
                        )}
                      </span>
                    </td>
                    {accountColumn && (
                      <td data-column="account" className="font-body max-w-36 px-3 py-2 text-text">
                        <AccountCell account={step.account} />
                      </td>
                    )}
                    <td className="font-numeric px-3 py-2 text-right text-text">
                      <Count value={step.rows} />
                    </td>
                    <td className="font-numeric px-3 py-2 text-right text-text">
                      <Count value={step.overlap} zeroEmpty />
                    </td>
                    {/* Edit and Delete do their own; the row is not opened by them. */}
                    <td className="px-3 py-1" onClick={(event) => event.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <Tooltip content="Edit">
                          <RowIconButton icon={SquarePen} label="Edit" onClick={() => onEdit(index)} />
                        </Tooltip>
                        <Tooltip content="Delete">
                          <RowIconButton icon={Trash2} label="Delete" onClick={() => onDelete(index)} />
                        </Tooltip>
                      </div>
                    </td>
                  </tr>
                  {isOpen && step.details && (
                    <ExpandedRow rowKey={step.name} colSpan={columnCount}>
                      <StepDetailsList details={step.details} />
                    </ExpandedRow>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <Button variant="secondary" icon={Plus} className="self-start" onClick={onAdd}>
        Add step
      </Button>
    </div>
  );
}

/**
 * What a step holds, under its open row: two panels across the row, one under the other, Map (its columns, with the
 * values set by hand under them) and Filter (its filters, with the sign under them).
 */
function StepDetailsList({ details }: { details: StepDetails }) {
  return (
    <div className="flex flex-col gap-3 p-3">
      <DetailsPanel
        title="Map"
        count={countOf(details.columns.length, 'column')}
        footer={
          details.set.length > 0 && (
            <DetailsFooter label="Set:">
              {details.set.map(({ field, value }) => (
                <Pill key={field}>
                  {field} = <strong className="font-semibold text-heading">{value}</strong>
                </Pill>
              ))}
            </DetailsFooter>
          )
        }
      >
        <ul className="divide-y divide-border">
          {details.columns.map(({ column, field }) => (
            <li key={column} className="flex items-center justify-between gap-4 px-3 py-1.5">
              <span className="font-body min-w-0 break-words text-text-secondary">{column}</span>
              <span className="font-label shrink-0 text-heading">{field}</span>
            </li>
          ))}
        </ul>
      </DetailsPanel>
      <DetailsPanel
        title="Filter"
        count={countOf(details.filters.length, 'filter')}
        footer={
          <DetailsFooter label="Sign:">
            <Pill>
              <strong className="font-semibold text-heading">{details.sign}</strong>
            </Pill>
            {details.includesCommission && (
              <Pill>
                {details.commissionPaidBy === 'other-side'
                  ? 'Includes commission paid by the other side'
                  : 'Includes commission'}
              </Pill>
            )}
          </DetailsFooter>
        }
      >
        {details.filters.length === 0 ? (
          <p data-empty className="font-caption px-3 py-2.5 text-text-muted">
            No filters: takes every row
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {details.filters.map(({ column, condition, values }, index) => (
              <li key={index} className="flex items-baseline justify-between gap-4 px-3 py-1.5">
                <span className="font-label min-w-0 break-words text-heading">{column}</span>
                <span className="font-body text-right text-text-secondary">
                  <FilterCondition condition={condition} values={values} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailsPanel>
    </div>
  );
}

/**
 * The condition of a filter and its values: a choice of the blank value alone reads `is empty` or `is not empty`.
 */
function FilterCondition({ condition, values }: { condition: string; values: string[] }) {
  if (values.length === 1 && values[0] === '(blank)' && (condition === 'is one of' || condition === 'is not one of'))
    return <>{condition === 'is one of' ? 'is empty' : 'is not empty'}</>;
  return (
    <>
      {condition} <strong className="font-medium text-heading">{values.join(', ')}</strong>
    </>
  );
}

/** A panel of the details of a step: a bar with its title and count, its lines, and a strip under them. */
function DetailsPanel({
  title,
  count,
  footer,
  children,
}: {
  title: string;
  /** The full count of its lines: `3 columns`, `0 filters`. */
  count: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={title} className="overflow-hidden rounded-lg border border-border bg-surface">
      <header className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-3 py-1.5">
        <span className="font-overline text-text-secondary">{title}</span>
        <span className="font-caption text-text-muted">{count}</span>
      </header>
      {children}
      {footer}
    </div>
  );
}

/** The strip under the lines of a panel: a label, then its values as pills. */
function DetailsFooter({ label, children }: { label: string; children: ReactNode }) {
  return (
    <footer className="flex flex-wrap items-center gap-1.5 border-t border-border bg-surface-muted/40 px-3 py-2">
      <span className="font-caption text-text-muted">{label}</span>
      {children}
    </footer>
  );
}

/** A value of the strip of a panel, in a neutral pill with a border. */
function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="font-caption rounded-sm border border-border-strong bg-surface px-2 py-0.5 text-text">
      {children}
    </span>
  );
}

/** The account of a step in the list: its short name, `From the rows`, or the account of the file marked so. */
function AccountCell({ account }: { account?: StepAccount }) {
  if (!account) return <span className="text-text-faint">—</span>;
  if (account.from === 'rows') return <CutText className="block text-text-muted">From the rows</CutText>;
  return (
    <CutText className="block">
      {account.name}
      {account.from === 'file' && <span className="text-text-muted"> (file)</span>}
    </CutText>
  );
}

/**
 * A count of rows; without a file to count, the empty value (user-interface.md 4.1).
 * @param zeroEmpty - none counts as nothing, such as no row taken by another step, and shows the empty value too.
 */
function Count({ value, zeroEmpty = false }: { value?: number; zeroEmpty?: boolean }) {
  if (value === undefined || (zeroEmpty && value === 0)) return <span className="text-text-faint">—</span>;
  return <>{formatNumber(value, 0)}</>;
}

export type UnmatchedRowsProps = {
  /** The rows no step takes, header first: the header of the file and its rows as they are. */
  rows: string[][];
  /** Saves them, from beside the heading; without it there is no Download. */
  onDownload?: () => void;
};

/**
 * The unmatched rows, those no step takes: the first 5, with every column of the file, under the heading `Unmatched
 * Rows Preview (first 5 rows)`, and their total under the table; nothing when every row is taken.
 */
export function UnmatchedRows({ rows, onDownload }: UnmatchedRowsProps) {
  const [header = [], ...data] = rows;
  if (data.length === 0) return null;
  return (
    <section aria-label="Unmatched Rows Preview (first 5 rows)" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-subheading text-heading">Unmatched Rows Preview (first 5 rows)</h3>
        {onDownload && (
          <Button variant="secondary" icon={Download} onClick={onDownload}>
            Download
          </Button>
        )}
      </div>
      <PreviewTable columns={header} rows={data.slice(0, 5)} />
      <p className="font-body text-text-muted">{`${countOf(data.length, 'row')} ${agree('is', data.length)} not taken by any step`}</p>
    </section>
  );
}

export type StepPreviewsProps = {
  fields: WizardField[];
  /** The rows and columns of every step, as the import gets them. */
  steps: StepRows[];
  /** The rows no step takes, header first. */
  untaken: string[][];
  /** The amounts of a step whose amount includes the commission, as the import stores them. */
  previewAmounts?: PreviewAmounts;
};

/** Confirm of the statement wizard and of the format editor: the preview of every step, then of the rows no step takes. */
export function StepPreviews({ fields, steps, untaken, previewAmounts }: StepPreviewsProps) {
  return (
    <>
      {steps.map((each) => (
        <section key={each.name} aria-label={each.name} className="flex flex-col gap-2">
          <StepPreview fields={fields} step={each} previewAmounts={previewAmounts} />
        </section>
      ))}
      <UnmatchedRows rows={untaken} />
    </>
  );
}
