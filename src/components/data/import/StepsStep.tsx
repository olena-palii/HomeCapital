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
import { BLANK_LABEL, FROM_ROWS, PREVIEW_ROW_COUNT, previewTitle } from './formatSteps';
import type { StepAccount, StepDetails } from './formatSteps';
import type { WizardField } from './MapStep';
import { PreviewTable } from './PreviewTable';
import { StepPreview } from './StepPreview';
import type { PreviewAmounts } from './StepPreview';

export type StepsStepProps = StepListProps & {
  untaken?: string[][];
  onDownload?: () => void;
  needed?: boolean;
  checked: boolean;
  issues?: string[];
};

export function StepsStep({ untaken, onDownload, needed = true, checked, issues = [], ...list }: StepsStepProps) {
  return (
    <div className="flex flex-col gap-4">
      {needed && list.steps.length === 0 && (
        <MessageBox kind={checked ? 'error' : 'warning'}>Add at least one step</MessageBox>
      )}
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
  steps: {
    name: string;
    rows?: number;
    overlap?: number;
    missing?: string[];
    account?: StepAccount;
    details?: StepDetails;
  }[];
  accountColumn?: boolean;
  defaultOpen?: string;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  onAdd: () => void;
};

export function StepList({ steps, accountColumn = false, defaultOpen, onEdit, onDelete, onAdd }: StepListProps) {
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
                      <Count value={step.overlap} emptyWhenZero />
                    </td>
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

function FilterCondition({ condition, values }: { condition: string; values: string[] }) {
  if (values.length === 1 && values[0] === BLANK_LABEL && (condition === 'is one of' || condition === 'is not one of'))
    return <>{condition === 'is one of' ? 'is empty' : 'is not empty'}</>;
  return (
    <>
      {condition} <strong className="font-medium text-heading">{values.join(', ')}</strong>
    </>
  );
}

function DetailsPanel({
  title,
  count,
  footer,
  children,
}: {
  title: string;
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

function DetailsFooter({ label, children }: { label: string; children: ReactNode }) {
  return (
    <footer className="flex flex-wrap items-center gap-1.5 border-t border-border bg-surface-muted/40 px-3 py-2">
      <span className="font-caption text-text-muted">{label}</span>
      {children}
    </footer>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="font-caption rounded-sm border border-border-strong bg-surface px-2 py-0.5 text-text">
      {children}
    </span>
  );
}

function AccountCell({ account }: { account?: StepAccount }) {
  if (!account) return <span className="text-text-faint">—</span>;
  if (account.from === 'rows') return <CutText className="block text-text-muted">{FROM_ROWS}</CutText>;
  return (
    <CutText className="block">
      {account.name}
      {account.from === 'file' && <span className="text-text-muted"> (file)</span>}
    </CutText>
  );
}

function Count({ value, emptyWhenZero = false }: { value?: number; emptyWhenZero?: boolean }) {
  if (value === undefined || (emptyWhenZero && value === 0)) return <span className="text-text-faint">—</span>;
  return <>{formatNumber(value, 0)}</>;
}

export type UnmatchedRowsProps = {
  rows: string[][];
  onDownload?: () => void;
};

const unmatchedTitle = previewTitle('Unmatched Rows');

export function UnmatchedRows({ rows, onDownload }: UnmatchedRowsProps) {
  const [header = [], ...data] = rows;
  if (data.length === 0) return null;
  return (
    <section aria-label={unmatchedTitle} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-subheading text-heading">{unmatchedTitle}</h3>
        {onDownload && (
          <Button variant="secondary" icon={Download} onClick={onDownload}>
            Download
          </Button>
        )}
      </div>
      <PreviewTable columns={header} rows={data.slice(0, PREVIEW_ROW_COUNT)} />
      <p className="font-body text-text-muted">{`${countOf(data.length, 'row')} ${agree('is', data.length)} not taken by any step`}</p>
    </section>
  );
}

export type StepPreviewsProps = {
  fields: WizardField[];
  steps: StepRows[];
  untaken: string[][];
  previewAmounts?: PreviewAmounts;
};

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
