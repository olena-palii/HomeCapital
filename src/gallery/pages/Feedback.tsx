import { useState } from 'react';
import { CircleAlert, CircleCheck, CircleCheckBig, RefreshCw, TriangleAlert } from 'lucide-react';
import {
  ProgressBar,
  Button,
  CutText,
  EmptyState,
  MessageBox,
  RefreshPill,
  Spinner,
  StatusBadge,
  SyncBadge,
  Toast,
  Tooltip,
} from '../../components/base';
import type { StatusKind, StatusVariant } from '../../components/base';
import { Example, Section } from '../chrome';

/** Every kind of status badge with an icon of its own. */
const statusKinds = [
  { kind: 'success' as StatusKind, icon: CircleCheckBig, label: 'Success' },
  { kind: 'warning' as StatusKind, icon: TriangleAlert, label: 'Warning' },
  { kind: 'error' as StatusKind, icon: CircleAlert, label: 'Error' },
  { kind: 'neutral' as StatusKind, icon: RefreshCw, label: 'Neutral' },
];

const statusLooks: readonly {
  key: string;
  title: string;
  variant: StatusVariant;
  clickable?: boolean;
  compact?: boolean;
  turning?: boolean;
}[] = [
  { key: 'still', title: 'Static', variant: 'solid' },
  { key: 'soft', title: 'Soft', variant: 'soft', clickable: true },
  { key: 'ghost', title: 'Ghost', variant: 'ghost', clickable: true },
  { key: 'turning', title: 'Turning', variant: 'solid', turning: true },
  { key: 'button', title: 'Clickable', variant: 'solid', clickable: true },
  { key: 'compactButton', title: 'Compact button', variant: 'solid', clickable: true, compact: true },
  { key: 'dot', title: 'Dot + label', variant: 'dot' },
];

/** StatusBadge and SyncBadge in every state, full, compact, and dot. */
export function BadgesPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Status badges" className="flex-col items-start gap-4">
        {statusLooks.map(({ key, title, variant, clickable, compact, turning }) => (
          <Example key={key} title={title}>
            <span className="flex flex-wrap gap-3">
              {statusKinds.map(({ kind, icon, label }) => (
                <StatusBadge
                  key={kind}
                  kind={kind}
                  icon={turning ? RefreshCw : icon}
                  label={label}
                  variant={variant}
                  tooltip={[`A ${kind} status.`]}
                  spinning={turning || ((variant === 'dot' || variant === 'ghost') && kind === 'neutral')}
                  onClick={clickable ? () => {} : undefined}
                  compact={compact}
                />
              ))}
            </span>
          </Example>
        ))}
      </Section>

      <Section title="Sync badge" className="flex-col items-start gap-4">
        <Example title="Full">
          <span className="flex flex-wrap gap-3">
            <SyncBadge state="checking" onClick={() => {}} tooltip={['Checking exchange rates...']} />
            <SyncBadge state="outdated" syncing onClick={() => {}} tooltip={['Syncing exchange rates...']} />
            <SyncBadge state="synced" onClick={() => {}} tooltip={['All rates are up to date.']} />
            <SyncBadge state="outdated" onClick={() => {}} tooltip={['Some rates are not up to date.']} />
            <SyncBadge state="missing" onClick={() => {}} tooltip={['At least one currency pair has no rates.']} />
          </span>
        </Example>
        <Example title="Compact">
          <span className="flex flex-wrap gap-3">
            <SyncBadge state="checking" compact onClick={() => {}} tooltip={['Checking exchange rates...']} />
            <SyncBadge state="outdated" syncing compact onClick={() => {}} tooltip={['Syncing exchange rates...']} />
            <SyncBadge state="synced" compact onClick={() => {}} tooltip={['All rates are up to date.']} />
            <SyncBadge state="outdated" compact onClick={() => {}} tooltip={['Some rates are not up to date.']} />
            <SyncBadge
              state="missing"
              compact
              onClick={() => {}}
              tooltip={['At least one currency pair has no rates.']}
            />
          </span>
        </Example>
        <Example title="Dot + label">
          <span className="flex flex-wrap gap-4">
            <SyncBadge state="synced" variant="dot" tooltip={['All rates are up to date.']} />
            <SyncBadge state="outdated" variant="dot" tooltip={['Some rates are not up to date.']} />
            <SyncBadge state="missing" variant="dot" tooltip={['At least one currency pair has no rates.']} />
            <SyncBadge state="outdated" syncing variant="dot" tooltip={['Syncing exchange rates...']} />
            <SyncBadge
              state="unverified"
              variant="dot"
              tooltip={[
                'Yahoo Finance does not know this ticker.',
                'Set the sync symbol, change the ticker, or add prices by hand.',
              ]}
            />
          </span>
        </Example>
      </Section>
    </div>
  );
}

/** Success, warning, and error message boxes, with and without a title. */
export function MessagesPage() {
  return (
    <Section title="Message boxes">
      <div className="grid w-full max-w-xl gap-4">
        <MessageBox kind="success" title="Import successful">
          248 records imported.
        </MessageBox>
        <MessageBox kind="success">All required fields are mapped.</MessageBox>
        <MessageBox kind="warning" title="Mapping incomplete">
          Map the required fields: Date, Amount.
        </MessageBox>
        <MessageBox kind="warning">Map the required fields: Date, Amount.</MessageBox>
        <MessageBox kind="error" title="Import finished with errors">
          3 rows could not be imported.
        </MessageBox>
        <MessageBox kind="error">The record could not be saved.</MessageBox>
      </div>
    </Section>
  );
}

/** Tooltips, spinners, and empty states. */
export function IndicatorsPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Tooltip">
        <Tooltip content="Weekly groceries at the market and the supermarket">
          <span className="font-body underline decoration-dotted">Weekly groceries at the marke...</span>
        </Tooltip>
      </Section>

      <Section title="Cut text">
        <span className="font-body flex w-40 text-text">
          <CutText>Weekly groceries at the market and the supermarket</CutText>
        </span>
        <span className="font-body flex w-40 text-text">
          <CutText>Groceries</CutText>
        </span>
      </Section>

      <Section title="Progress bar" className="flex-col items-start gap-3">
        <ProgressBar value={0} label="0.0%" aria-label="Progress" />
        <ProgressBar value={60} label="60.0%" aria-label="Progress" />
        <ProgressBar value={104} label="104.0%" aria-label="Progress" />
      </Section>

      <Section title="Spinner">
        <Spinner />
        <Spinner className="size-5" />
      </Section>

      <Section title="Empty state">
        <EmptyState text="No data found" className="w-64 rounded-lg border border-border p-6" />
        <EmptyState
          icon={CircleAlert}
          tone="danger"
          text="Could not load the records"
          className="w-64 rounded-lg border border-border p-6"
        />
      </Section>
    </div>
  );
}

/** Refresh pill and toast notification inside the Feedback group. */
export function RefreshPillPage() {
  const [toastOpen, setToastOpen] = useState(false);
  return (
    <div className="flex flex-col gap-8">
      <Section title="Refresh pill">
        {/* Scrolls like the working area, with its 24px bottom padding: the pill stays on that padding. */}
        <div className="h-64 w-full max-w-xl overflow-y-auto rounded-lg border border-border bg-surface px-6 pt-6 pb-6">
          <div className="flex min-h-full flex-col">
            <div className="flex flex-col gap-2">
              {Array.from({ length: 12 }, (_, index) => (
                <p key={index} className="font-body text-text">
                  Row {index + 1}
                </p>
              ))}
            </div>
            <RefreshPill onRefresh={() => {}} />
          </div>
        </div>
      </Section>

      <Section title="Toast">
        <Button variant="secondary" onClick={() => setToastOpen(true)}>
          Show toast
        </Button>
        {toastOpen && (
          <Toast
            tone="success"
            icon={CircleCheck}
            message="Transaction approved"
            action={{ label: 'Open', onClick: () => {} }}
            onClose={() => setToastOpen(false)}
          />
        )}
      </Section>
    </div>
  );
}
