import type { CheckedState } from '../base';
import type { Selection } from './types';

export const noSelection: Selection = { all: false, ids: [] };

export function isSelected(selection: Selection, id: number): boolean {
  return selection.all ? !selection.except.includes(id) : selection.ids.includes(id);
}

export function toggleRow(selection: Selection, id: number, ticked: boolean, total: number): Selection {
  const without = (ids: number[]) => ids.filter((other) => other !== id);
  if (selection.all) {
    const except = ticked ? without(selection.except) : [...selection.except, id];
    return except.length === total ? { all: false, ids: [] } : { all: true, except };
  }
  const ids = ticked ? [...selection.ids, id] : without(selection.ids);
  return ids.length === total ? { all: true, except: [] } : { all: false, ids };
}

export function headerState(selection: Selection): CheckedState {
  const picked = selection.all ? selection.except : selection.ids;
  if (picked.length > 0) return 'indeterminate';
  return selection.all;
}

export function selectedCount(selection: Selection, total: number): number {
  return selection.all ? total - selection.except.length : selection.ids.length;
}
