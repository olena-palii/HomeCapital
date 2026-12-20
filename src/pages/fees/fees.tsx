import type { FeeRecordTable } from '@services';
import { countOf } from '../../format/formatters';
import { RecordFees } from './RecordFees';

export function recordFees(table: FeeRecordTable, noun: string) {
  return {
    detailsExtra: (row: { id: number }, page: { scope: { currency: string } | undefined; answer: unknown }) => (
      <RecordFees table={table} id={row.id} noun={noun} currency={page.scope?.currency} version={page.answer} />
    ),
    deleteNote: async (selection: number[] | object, count: number): Promise<string | null> => {
      const { commissions, taxes } = await window.api.fees.counts(table, selection);
      const fees = [
        ...(commissions > 0 ? [countOf(commissions, 'commission')] : []),
        ...(taxes > 0 ? [countOf(taxes, 'tax')] : []),
      ];
      if (fees.length === 0) return null;
      return `${fees.join(' and ')} charged on ${count === 1 ? 'it' : 'them'} will stay, linked to nothing.`;
    },
  };
}
