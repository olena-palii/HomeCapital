import type { CheckedState } from '../base';
import type { Selection } from './types';

/** No record selected on any page. */
export const noSelection: Selection = { all: false, ids: [] };

/** Whether the row with this id is ticked. */
export function isSelected(selection: Selection, id: number): boolean {
  return selection.all ? !selection.except.includes(id) : selection.ids.includes(id);
}

/**
 * The selection after a row is ticked or unticked. When the ids picked one by one, or unticked, reach `total`, it
 * turns to the other way round: every record, or none.
 */
export function toggleRow(selection: Selection, id: number, ticked: boolean, total: number): Selection {
  const without = (ids: number[]) => ids.filter((other) => other !== id);
  if (selection.all) {
    const except = ticked ? without(selection.except) : [...selection.except, id];
    return except.length === total ? { all: false, ids: [] } : { all: true, except };
  }
  const ids = ticked ? [...selection.ids, id] : without(selection.ids);
  return ids.length === total ? { all: true, except: [] } : { all: false, ids };
}

/** What the header checkbox shows: every record selected, none, or some. */
export function headerState(selection: Selection): CheckedState {
  const picked = selection.all ? selection.except : selection.ids;
  if (picked.length > 0) return 'indeterminate';
  return selection.all;
}

/** How many records are selected on every page: the picked ones, or the matching ones but the unticked. */
export function selectedCount(selection: Selection, total: number): number {
  return selection.all ? total - selection.except.length : selection.ids.length;
}
