// The year selection of user-interface.md 3.4.

export type PageType = 'data' | 'report' | 'comparison';
export type DataYearSelection = { type: 'data'; year: number | 'all' };
export type YearSelection =
  DataYearSelection | { type: 'report'; year: number } | { type: 'comparison'; a: number; b: number };

/**
 * The year selection on a page of another type, by the rules of user-interface.md 3.4.
 * @param selection - what is selected on the page being left.
 * @param pageType - the type of the page being opened.
 * @param yearList - every year of the list, oldest first.
 * @returns the selection of type `pageType`.
 */
export function switchYearSelectionType(
  selection: YearSelection,
  pageType: PageType,
  yearList: number[],
): YearSelection {
  if (selection.type === pageType) return selection;
  const latest = yearList[yearList.length - 1];
  // The one year a selection stands for: the later compared year, or the latest for All.
  const year =
    selection.type === 'comparison'
      ? Math.max(selection.a, selection.b)
      : selection.year === 'all'
        ? latest
        : selection.year;
  switch (pageType) {
    case 'data':
    case 'report':
      return { type: pageType, year };
    case 'comparison': {
      const index = yearList.indexOf(year);
      if (index > 0) return { type: 'comparison', a: yearList[index - 1], b: year };
      return { type: 'comparison', a: year, b: yearList[index + 1] ?? year };
    }
  }
}

/**
 * The year selection after the year list is reloaded: a year no longer in the list becomes the latest one.
 * @param selection - what is selected on the data page (only data pages change records).
 * @param yearList - the new year list, oldest first.
 * @returns the selection, still of a data page.
 */
export function refreshYearSelection(selection: DataYearSelection, yearList: number[]): DataYearSelection {
  if (selection.year === 'all' || yearList.includes(selection.year)) return selection;
  return { type: 'data', year: yearList[yearList.length - 1] };
}
