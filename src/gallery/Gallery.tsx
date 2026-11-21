import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowLeftRight,
  ChartColumn,
  CircleAlert,
  CircleCheckBig,
  Database,
  Download,
  Menu,
  Plus,
  RefreshCw,
  Settings,
  SquarePen,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import {
  BorderedIconButton,
  Button,
  Checkbox,
  EmptyState,
  IconButton,
  MessageBox,
  MultiSelect,
  RefreshPill,
  RowIconButton,
  SearchSelect,
  Select,
  Spinner,
  StatusBadge,
  Tabs,
  ToggleGroup,
  Tooltip,
} from '../components/base';
import type { CheckedState, StatusKind } from '../components/base';
import { SyncBadge } from '../components/data/SyncBadge';
import { TotalBlock } from '../components/data/TotalBlock';
import { DialogExamples } from './DialogExamples';
import { FieldExamples } from './FieldExamples';
import { TableExamples } from './TableExamples';
import { RecordDialogExamples } from './RecordDialogExamples';
import { ImportWizardExamples } from './ImportWizardExamples';

// Every component in every state, opened with `npm run gallery` to review the look after a change.

type Currency = 'EUR' | 'UAH' | 'USD' | 'CZK';
type Column = 'date' | 'amount' | 'category' | 'description';
type Line = 'total' | 'mandatory' | 'regular';

/** Every kind of status badge with an icon of its own. */
const statusKinds = [
  { kind: 'success' as StatusKind, icon: CircleCheckBig, label: 'Success' },
  { kind: 'warning' as StatusKind, icon: TriangleAlert, label: 'Warning' },
  { kind: 'error' as StatusKind, icon: CircleAlert, label: 'Error' },
  { kind: 'neutral' as StatusKind, icon: RefreshCw, label: 'Neutral' },
];

const currencies = [
  { value: 'EUR' as const, label: 'EUR' },
  { value: 'UAH' as const, label: 'UAH' },
  { value: 'USD' as const, label: 'USD' },
  { value: 'CZK' as const, label: 'CZK', disabled: true, hint: 'Exchange rates for CZK are not downloaded yet.' },
];

const columns = [
  { value: 'date' as const, label: 'Date' },
  { value: 'amount' as const, label: 'Amount' },
  { value: 'category' as const, label: 'Category' },
  { value: 'description' as const, label: 'Description' },
];

const categories = [
  { value: 'food' as const, label: 'Food' },
  { value: 'home' as const, label: 'Household goods, repairs, and everything else for the apartment' },
];

const lines = [
  { value: 'total' as const, label: 'Total' },
  { value: 'mandatory' as const, label: 'Mandatory' },
  { value: 'regular' as const, label: 'Regular' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="font-overline text-text-secondary">
        {title}
      </h2>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

type GalleryTab = 'base' | 'table' | 'import' | 'reports';

const galleryTabs = [
  { value: 'base' as const, label: 'Base' },
  { value: 'table' as const, label: 'Table' },
  { value: 'import' as const, label: 'Import' },
  { value: 'reports' as const, label: 'Reports' },
];

export function Gallery() {
  const [tab, setTab] = useState<GalleryTab>('base');

  return (
    // The page scrolls inside main, which keeps room for the scroll bar: the tabs do not move between tabs.
    <main className="flex h-screen flex-col gap-6 overflow-y-auto p-6 [scrollbar-gutter:stable]">
      <h1 className="font-title text-heading">Grand Capital: component gallery</h1>
      <Tabs label="Component groups" value={tab} onChange={setTab} tabs={galleryTabs} className="flex flex-col gap-8">
        {tab === 'base' && <BaseExamples />}
        {tab === 'table' && <TableTab />}
        {tab === 'import' && (
          <Section title="Import wizard">
            <ImportWizardExamples />
          </Section>
        )}
        {tab === 'reports' && <EmptyState text="No components yet" className="rounded-lg border border-border p-6" />}
      </Tabs>
    </main>
  );
}

/** components/data: the table of a data page, its parts, and its dialogs. */
function TableTab() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Sync badge">
        <SyncBadge state="checking" />
        <SyncBadge state="synced" />
        <SyncBadge state="outdated" />
        <SyncBadge state="missing" />
        <SyncBadge state="outdated" syncing />
      </Section>

      <Section title="Total block">
        {/* Without the warning on the first row, with it on the second. */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-12">
            <TotalBlock
              label="Total expenses"
              amount={32919.92}
              currency="EUR"
              symbol="€"
              count={248}
              unconverted={0}
            />
            <TotalBlock label="Total expenses" amount={120} currency="EUR" symbol="€" count={1} unconverted={0} />
            <TotalBlock label="Total expenses" amount={0} currency="EUR" symbol="€" count={0} unconverted={0} />
          </div>
          <div className="flex flex-wrap gap-12">
            <TotalBlock
              label="Total expenses"
              amount={32799.92}
              currency="EUR"
              symbol="€"
              count={248}
              unconverted={1}
            />
            <TotalBlock label="Total expenses" amount={31540.4} currency="EUR" symbol="€" count={248} unconverted={3} />
          </div>
        </div>
      </Section>

      <Section title="Record dialogs">
        <RecordDialogExamples />
      </Section>

      <Section title="Data table">
        <TableExamples />
      </Section>
    </div>
  );
}

/** components/base: the general controls. */
function BaseExamples() {
  const [menuTab, setMenuTab] = useState<'data' | 'reports'>('data');
  const [currency, setCurrency] = useState<Currency | undefined>('EUR');
  const [empty, setEmpty] = useState<Currency | undefined>(undefined);
  const [visible, setVisible] = useState<Column[]>(['date', 'amount']);
  const [category, setCategory] = useState<'food' | 'home' | undefined>('home');
  const [line, setLine] = useState<Line>('total');
  const [shown, setShown] = useState<Line[]>(['total', 'regular']);
  const [mandatory, setMandatory] = useState(false);
  const [converted, setConverted] = useState(true);
  const [searched, setSearched] = useState<string | undefined>('EUR');
  const [original, setOriginal] = useState(false);
  const [partial, setPartial] = useState<CheckedState>('indeterminate');

  return (
    <div className="flex flex-col gap-8">
      <Section title="Buttons">
        <Button variant="primary" icon={Plus}>
          Add
        </Button>
        <Button variant="accent" icon={SquarePen}>
          Update
        </Button>
        <Button variant="danger" icon={Trash2}>
          Delete
        </Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="primary" disabled>
          Disabled
        </Button>
        <Button variant="secondary" icon={Upload} size="wide">
          Import CSV
        </Button>
        <Button variant="secondary" icon={Download} size="wide">
          Export CSV
        </Button>
        <span className="group inline-flex items-center gap-2 rounded-md px-2 hover:bg-surface-muted">
          <span className="font-body">Hover this row</span>
          <RowIconButton icon={SquarePen} label="Edit" />
        </span>
        {/* The toggle of converted amounts in the header, pressed and not pressed. */}
        <BorderedIconButton
          icon={ArrowLeftRight}
          label="Convert to EUR"
          pressed={converted}
          onClick={() => setConverted(!converted)}
        />
        <BorderedIconButton
          icon={ArrowLeftRight}
          label="Convert to EUR"
          pressed={original}
          onClick={() => setOriginal(!original)}
        />
      </Section>

      <Section title="Dialogs">
        <DialogExamples />
      </Section>

      <Section title="Dropdowns">
        <Select
          aria-label="Currency with a disabled option"
          value={currency}
          onChange={setCurrency}
          options={currencies}
          placeholder="Currency"
        />
        <Select value={empty} onChange={setEmpty} options={currencies} placeholder="Placeholder" />
        <MultiSelect
          value={visible}
          onChange={setVisible}
          options={columns}
          placeholder="Columns"
          allLabel="All columns"
        />
        <Select value={category} onChange={setCategory} options={categories} placeholder="Category" />
        <SearchSelect
          aria-label="Currency with search"
          value={searched}
          onChange={setSearched}
          options={[
            { value: 'EUR', label: 'EUR', description: 'Euro' },
            { value: 'USD', label: 'USD', description: 'US Dollar' },
            { value: 'UAH', label: 'UAH', description: 'Ukrainian Hryvnia' },
            { value: 'PLN', label: 'PLN', description: 'Polish Zloty' },
            { value: 'CZK', label: 'CZK', description: 'Czech Koruna' },
          ]}
          searchPlaceholder="Search currency..."
        />
        <Select
          aria-label="No options"
          value={undefined}
          onChange={() => {}}
          options={[]}
          placeholder="Select category..."
          emptyText="No categories"
        />
      </Section>

      <Section title="Form fields">
        <FieldExamples />
      </Section>

      <Section title="Checkboxes and toggles">
        <Checkbox checked={mandatory} onChange={setMandatory} label="Mandatory" />
        <Checkbox checked={partial} onChange={setPartial} label="Partly selected" />
        <Checkbox checked disabled onChange={() => {}} label="Disabled" />
        <ToggleGroup type="single" value={line} onChange={setLine} options={lines} />
        <ToggleGroup type="multiple" value={shown} onChange={setShown} options={lines} />
      </Section>

      <Section title="Tooltip, spinner, empty state">
        <Tooltip content="Weekly groceries at the market and the supermarket">
          <span className="font-body underline decoration-dotted">Weekly groceries at the marke...</span>
        </Tooltip>
        <Spinner />
        <Spinner className="size-5" />
        <EmptyState text="No data found" className="w-64 rounded-lg border border-border p-6" />
        <EmptyState
          icon={CircleAlert}
          tone="danger"
          text="Could not load the records"
          className="w-64 rounded-lg border border-border p-6"
        />
      </Section>

      <Section title="Tabs and icon buttons">
        <Tabs
          label="Menu"
          value={menuTab}
          onChange={setMenuTab}
          tabs={[
            { value: 'data', label: 'Data', icon: Database },
            { value: 'reports', label: 'Reports', icon: ChartColumn },
          ]}
          className="w-56 bg-surface-muted"
        >
          <p className="font-body p-4 text-text">{menuTab === 'data' ? 'Data menu' : 'Reports menu'}</p>
        </Tabs>
        <span className="inline-flex gap-3">
          <IconButton icon={Menu} label="Hide menu" />
          <IconButton icon={Settings} label="Settings" />
        </span>
      </Section>

      <Section title="Status badges">
        <div className="grid gap-3">
          {/* Still, turning, and clickable. */}
          {(['still', 'turning', 'button'] as const).map((look) => (
            <span key={look} className="flex gap-3">
              {statusKinds.map(({ kind, icon, label }) => (
                <StatusBadge
                  key={kind}
                  kind={kind}
                  icon={look === 'turning' ? RefreshCw : icon}
                  label={label}
                  tooltip={[`A ${kind} status.`]}
                  spinning={look === 'turning'}
                  onClick={look === 'button' ? () => {} : undefined}
                />
              ))}
            </span>
          ))}
        </div>
      </Section>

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
    </div>
  );
}
