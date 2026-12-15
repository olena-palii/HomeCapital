import { useState } from 'react';
import { CircleCheck, ListPlus, RotateCcw, Undo2 } from 'lucide-react';
import type { RuleResultInput } from '@services';
import { Button, Dialog, DialogBody, DialogFooter, Toast } from '../../components/base';
import { DetailsPanel, TransactionRecordsSection, TransactionStatusBadge } from '../../components/data';
import { RuleForm } from '../../pages/rules/RuleForm';
import { RuleFromRecordConditions } from '../../pages/rules/RuleFromRecordConditions';
import type { RuleFromRecordRow, RuleRow } from '../../pages/rules/RuleFromRecordConditions';
import { draftOf, fieldOptions, newKey } from '../../pages/rules/rule-form';
import type { RuleChoices, RuleFormValues } from '../../pages/rules/rule-form';
import { Example, Section } from '../chrome';

const text = [
  'is',
  'is not',
  'is one of',
  'contains',
  'does not contain',
  'contains one of',
  'starts with',
  'ends with',
  'equals',
] as const;

/** Invented lists of the form: the fields of a condition, two banks, an account, and two categories. */
const choices: Partial<RuleChoices> = {
  fields: [
    { value: 'account', label: 'Account', kind: 'choice', operators: ['is one of', 'is not one of'] },
    { value: 'amount', label: 'Amount', kind: 'number', operators: ['equals', 'less than', 'between', 'is one of'] },
    { value: 'bank_category', label: 'Bank Category', kind: 'text', operators: [...text] },
    { value: 'counterparty', label: 'Counterparty', kind: 'text', operators: [...text] },
    { value: 'currency', label: 'Currency', kind: 'choice', operators: ['is one of', 'is not one of'] },
    { value: 'date', label: 'Date', kind: 'date', operators: ['before', 'after', 'between'] },
    { value: 'description', label: 'Description', kind: 'text', operators: [...text] },
    { value: 'institution', label: 'Institution', kind: 'choice', operators: ['is one of', 'is not one of'] },
    { value: 'reference', label: 'Reference', kind: 'text', operators: [...text] },
    { value: 'transaction_type', label: 'Transaction Type', kind: 'text', operators: [...text] },
  ],
  institutions: [
    { id: 1, name: 'Revolut', kind: 'bank', code: null, created_at: 0, updated_at: null, origin: 'manual' },
    { id: 2, name: 'Monobank', kind: 'bank', code: null, created_at: 0, updated_at: null, origin: 'manual' },
  ],
  accounts: [{ id: 5, label: 'Revolut - Main •• 4410' } as NonNullable<RuleChoices['accounts']>[number]],
  currencies: [{ code: 'EUR', name: 'Euro' }],
  categories: [
    { id: 7, name: 'Transport' } as NonNullable<RuleChoices['categories']>[number],
    { id: 8, name: 'Groceries' } as NonNullable<RuleChoices['categories']>[number],
  ],
  incomeCategories: [],
};

/** The rows of step 1 of `UBER *TRIP PRAGUE`, -12.50 EUR of Revolut. */
const startRows: RuleFromRecordRow[] = [
  { field: 'description', operator: 'contains', values: ['UBER *TRIP PRAGUE'], primary: true, checked: true },
  { field: 'counterparty', operator: 'contains', values: ['Uber BV'], primary: true, checked: false },
  { field: 'bank_category', operator: 'is one of', values: ['4121'], primary: true, checked: false },
  { field: 'transaction_type', operator: 'is one of', values: ['CARD_PAYMENT'], primary: true, checked: false },
  { field: 'institution', operator: 'is one of', values: ['1'], primary: true, checked: false },
  { field: 'reference', operator: 'is one of', values: ['R-2026-0311'], primary: false, checked: false },
  { field: 'amount', operator: 'equals', values: ['-12.5'], primary: false, checked: false },
  { field: 'account', operator: 'is one of', values: ['5'], primary: false, checked: false },
  { field: 'currency', operator: 'is one of', values: ['EUR'], primary: false, checked: false },
  { field: 'date', operator: 'between', values: ['2026-03-11', '2026-03-11'], primary: false, checked: false },
];

const transport: RuleResultInput = { action: 'create', table: 'expenses', category_id: 7 };

/** The rule Taxi of the user: Description contains one of Bolt, Liftago, Expense of Transport. */
const taxi = {
  id: 3,
  name: 'Taxi',
  result: 'Expense · Transport',
  conditions: [{ field: 'description', operator: 'contains one of', values: ['Bolt', 'Liftago'] }],
} as unknown as RuleRow;

/** Step 2 of a new rule from the checked Description. */
const newRule = (): RuleFormValues => ({
  name: 'UBER *TRIP PRAGUE',
  enabled: true,
  priority: '0',
  conditions: [{ key: newKey(), field: 'description', operator: 'contains', values: ['UBER *TRIP PRAGUE'] }],
  results: [draftOf(transport)],
  level: 'sure',
  autoApprove: false,
});

/** Step 2 of Taxi with the description and the institution added, each marked New. */
const addedToTaxi = (): RuleFormValues => ({
  name: 'Taxi',
  enabled: true,
  priority: '10',
  conditions: [
    {
      key: newKey(),
      field: 'description',
      operator: 'contains one of',
      values: ['Bolt', 'Liftago', 'UBER *TRIP PRAGUE'],
      added: ['UBER *TRIP PRAGUE'],
    },
    { key: newKey(), field: 'institution', operator: 'is one of', values: ['2', '1'], added: ['1'] },
  ],
  results: [draftOf(transport)],
  level: 'suggestion',
  autoApprove: false,
});

const title = 'Make a rule from UBER *TRIP PRAGUE · -12.50 EUR';
const noop = () => {};

/** Step 1 with its own rows, as the dialog holds them. */
function StepOne({ more: startMore, similar, onClose }: { more: boolean; similar: boolean; onClose: () => void }) {
  const [rows, setRows] = useState(() =>
    startRows.map((row) => (similar && row.field === 'institution' ? { ...row, checked: true } : row)),
  );
  const [more, setMore] = useState(startMore);
  const [picked, setPicked] = useState<number | null>(similar ? 3 : null);
  const [stopOffer, setStopOffer] = useState(false);
  return (
    <Dialog title={title} size="wide" onClose={onClose}>
      <DialogBody>
        <RuleFromRecordConditions
          rows={rows}
          fields={fieldOptions(choices, rows)}
          more={more}
          onMore={() => setMore(!more)}
          onChange={(index, changed) => setRows(rows.map((row, at) => (at === index ? { ...row, ...changed } : row)))}
          rules={similar ? [taxi] : []}
          picked={picked}
          onPick={setPicked}
          choices={choices}
          result={transport}
          stopOffer={stopOffer}
          onStopOffer={setStopOffer}
        />
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!rows.some((row) => row.checked)} onClick={onClose}>
          Next
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Step 2: the form of the rule with Back, Cancel, and Save. */
function StepTwo({ start, onClose }: { start: () => RuleFormValues; onClose: () => void }) {
  const [values, setValues] = useState(start);
  return (
    <Dialog title={title} size="wide" onClose={onClose}>
      <DialogBody>
        <RuleForm values={values} onChange={setValues} choices={choices} fieldErrors={{}} clearError={noop} />
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Back
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" onClick={onClose}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

type Shown = 'more' | 'similar' | 'new' | 'added' | null;

/** Make a rule from a record: the toast of New record, the two steps of its dialog, and Make a rule in the details. */
export function RuleFromRecordPage() {
  const [shown, setShown] = useState<Shown>(null);
  const [toast, setToast] = useState(false);
  const close = () => setShown(null);
  return (
    <div className="flex flex-col gap-10">
      <Section title="Toast after New record">
        <Button variant="secondary" size="wide" onClick={() => setToast(true)}>
          New record of the whole amount
        </Button>
        {toast && (
          <Toast
            tone="success"
            icon={CircleCheck}
            message="Transaction approved"
            action={{ label: 'Make a rule', onClick: () => setShown('more') }}
            durationMs={0}
            onClose={() => setToast(false)}
          />
        )}
      </Section>

      <Section title="Make a rule dialog">
        <Button variant="secondary" size="wide" onClick={() => setShown('more')}>
          Step 1 with Show more open
        </Button>
        <Button variant="secondary" size="wide" onClick={() => setShown('similar')}>
          Step 1 with a similar rule
        </Button>
        <Button variant="secondary" size="wide" onClick={() => setShown('new')}>
          Step 2 of a new rule
        </Button>
        <Button variant="secondary" size="wide" onClick={() => setShown('added')}>
          Step 2 of an existing rule
        </Button>
        {shown === 'more' && <StepOne more similar={false} onClose={close} />}
        {shown === 'similar' && <StepOne more={false} similar onClose={close} />}
        {shown === 'new' && <StepTwo start={newRule} onClose={close} />}
        {shown === 'added' && <StepTwo start={addedToTaxi} onClose={close} />}
      </Section>

      <Section title="Make a rule in the details" className="flex-col items-stretch gap-6">
        <Example title="Approved: one record of the amount">
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="approved" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-11</span> },
                { label: 'Account', value: 'Revolut - Main •• 4410' },
                { label: 'Amount', value: <span className="font-numeric">-12.50 EUR</span> },
                { label: 'Description', value: 'UBER *TRIP PRAGUE' },
              ]}
              relations={null}
              actions={
                <>
                  <Button variant="secondary" icon={Undo2} onClick={noop}>
                    Undo approval
                  </Button>
                  <Button variant="secondary" icon={ListPlus} onClick={noop}>
                    Make a rule
                  </Button>
                </>
              }
              onClose={noop}
            >
              <TransactionRecordsSection
                status="approved"
                amount={-12.5}
                currency="EUR"
                linked={-12.5}
                remainder={0}
                records={[
                  {
                    table: 'expenses',
                    id: 101,
                    original_amount: 12.5,
                    adds: -12.5,
                    description: null,
                    label: 'Transport',
                    splittable: true,
                  },
                ]}
                onOpenRecord={noop}
                onEditRecord={noop}
                onSplitRecord={noop}
                onDeleteRecord={noop}
              />
            </DetailsPanel>
          </div>
        </Example>
        <Example title="Ignored">
          <div className="relative h-100 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="ignored" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-14</span> },
                { label: 'Account', value: 'Revolut - Main •• 4410' },
                { label: 'Amount', value: <span className="font-numeric">0.00 EUR</span> },
                { label: 'Description', value: 'CARD VERIFICATION CHECK' },
              ]}
              relations={null}
              actions={
                <>
                  <Button variant="secondary" icon={RotateCcw} onClick={noop}>
                    Restore
                  </Button>
                  <Button variant="secondary" icon={ListPlus} onClick={noop}>
                    Make a rule
                  </Button>
                </>
              }
              onClose={noop}
            >
              <TransactionRecordsSection
                status="ignored"
                amount={0}
                currency="EUR"
                linked={0}
                remainder={0}
                records={[]}
              />
            </DetailsPanel>
          </div>
        </Example>
      </Section>
    </div>
  );
}
