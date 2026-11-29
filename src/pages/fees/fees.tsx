// What the pages of records share for the fees of their records.

import type { FeeRecordTable } from '@services';
import { countOf } from '../../format/formatters';
import { RecordFees } from './RecordFees';

/**
 * What a page of records adds for the fees of its records: the section of the details panel, and what Confirm
 * Deletion says of the fees that stay.
 * @param table - the table of the records.
 * @param noun - a record in the singular: "transfer".
 */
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
