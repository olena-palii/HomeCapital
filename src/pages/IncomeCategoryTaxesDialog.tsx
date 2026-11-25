import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { IncomeCategoryTax } from '@services';
import {
  AmountInput,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  FormStack,
  IconButton,
  MessageBox,
  TextInput,
} from '../components/base';
import { useSave } from '../components/data';

/** A line of the dialog: the year and the rate as typed. */
type Line = { key: number; year: string; tax_rate: string };

export type IncomeCategoryTaxesDialogProps = {
  /** The category whose taxes the dialog edits. */
  category: { id: number; name: string };
  /** Called when the dialog closes; `saved` after a save. */
  onClose: (saved: boolean) => void;
};

const lineOf = (tax: IncomeCategoryTax, key: number): Line => ({
  key,
  year: String(tax.year),
  tax_rate: String(tax.tax_rate),
});

/**
 * The taxes of an income category, a rate per year (user-interface.md 5.6): a line per year with its Tax %, Add Year
 * for one more, and a button on each line that removes it. Save replaces the taxes of the category.
 */
export function IncomeCategoryTaxesDialog({ category, onClose }: IncomeCategoryTaxesDialogProps) {
  // `undefined` while the stored taxes load.
  const [lines, setLines] = useState<Line[]>();
  // The key of the next new line: lines keep their inputs when one above them is removed.
  const [nextKey, setNextKey] = useState(0);
  useEffect(() => {
    let current = true;
    void window.api.incomeCategories
      .taxes(category.id)
      .catch(() => [])
      .then((taxes) => {
        if (!current) return;
        setLines(taxes.map(lineOf));
        setNextKey(taxes.length);
      });
    return () => {
      current = false;
    };
  }, [category.id]);

  // A line left blank is not a tax.
  const filled = (lines ?? []).filter((line) => line.year !== '' || line.tax_rate !== '');
  const { saving, fieldErrors, message, save, clearError } = useSave(async () => {
    const result = await window.api.incomeCategories.setTaxes(
      category.id,
      // A year or a rate that is not a number goes as typed, so the backend names it.
      filled.map((line) => ({
        year: line.year,
        tax_rate: line.tax_rate === '' || Number.isNaN(Number(line.tax_rate)) ? line.tax_rate : Number(line.tax_rate),
      })),
    );
    if (result.ok) {
      onClose(true);
      return null;
    }
    const fields: Record<string, string> = {};
    const others: string[] = [];
    for (const issue of result.issues) {
      // An issue names its line by its place among the lines sent: shown under the field of that line.
      const [, index, field] = /^taxes\.(\d+)\.(\w+)$/.exec(issue.field ?? '') ?? [];
      const line = filled[Number(index)];
      if (line && field) fields[`${line.key}.${field}`] ??= issue.message;
      else others.push(issue.message);
    }
    return { fields, message: others.length > 0 ? others.join('\n') : null };
  });
  const change = (key: number, field: 'year' | 'tax_rate', value: string) => {
    setLines((lines ?? []).map((line) => (line.key === key ? { ...line, [field]: value } : line)));
    clearError(`${key}.${field}`);
  };
  const add = () => {
    setLines([...(lines ?? []), { key: nextKey, year: '', tax_rate: '' }]);
    setNextKey(nextKey + 1);
  };

  return (
    <Dialog title="Category Taxes" onClose={() => onClose(false)} busy={saving}>
      <DialogBody>
        <FormStack>
          {message && <MessageBox kind="error">{message}</MessageBox>}
          <p className="font-body text-text-muted">
            The share of the incomes of <strong className="text-text">{category.name}</strong> expected to go to taxes,
            by year. A rate holds from its year until the next year that has one.
          </p>
          {lines?.length === 0 && <p className="font-body text-text-faint">No taxes</p>}
          {lines?.map((line, index) => (
            <div key={line.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-4">
              <TextInput
                label="Year"
                required
                placeholder="YYYY"
                value={line.year}
                onChange={(text) => change(line.key, 'year', text.replace(/\D/g, '').slice(0, 4))}
                error={fieldErrors[`${line.key}.year`]}
                disabled={saving}
              />
              <AmountInput
                label="Tax %"
                required
                placeholder="0"
                value={line.tax_rate}
                onChange={(text) => change(line.key, 'tax_rate', text)}
                error={fieldErrors[`${line.key}.tax_rate`]}
                disabled={saving}
              />
              {/* Under the labels, in line with the inputs. */}
              <IconButton
                icon={Trash2}
                label={`Remove line ${index + 1}`}
                className="mt-6"
                onClick={() => setLines(lines.filter((other) => other.key !== line.key))}
                disabled={saving}
              />
            </div>
          ))}
          <div>
            <Button variant="secondary" icon={Plus} onClick={add} disabled={saving || lines === undefined}>
              Add Year
            </Button>
          </div>
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={() => onClose(false)} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving || lines === undefined}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
