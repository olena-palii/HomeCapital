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

/**
 * The year selection one step earlier or later, for the arrows and the keys of the year filter.
 * @param selection - what is selected on the open page.
 * @param step - `-1` for the year before, `1` for the year after.
 * @param yearList - every year of the list, oldest first.
 * @returns on a data page the neighbour in the circle of the years and All, where All stands between the latest and
 * the earliest year; on a report page the neighbouring year; on a comparison page both years moved by one, see
 * `stepComparison`. `selection` itself when there is no step: at the end of the list on a report or comparison
 * page, and for a year that is not in the list.
 */
export function stepYearSelection(selection: YearSelection, step: -1 | 1, yearList: number[]): YearSelection {
  if (selection.type === 'comparison') return stepComparison(selection, step, yearList);
  if (selection.type === 'data') {
    const circle: (number | 'all')[] = [...yearList, 'all'];
    const index = circle.indexOf(selection.year);
    if (index === -1) return selection;
    return { type: 'data', year: circle[(index + step + circle.length) % circle.length] };
  }
  const index = yearList.indexOf(selection.year);
  const year = index === -1 ? undefined : yearList[index + step];
  return year === undefined ? selection : { type: 'report', year };
}

type ComparisonYearSelection = Extract<YearSelection, { type: 'comparison' }>;

/**
 * The compared years one step earlier or later. Both years move by one, so their distance and their order stay.
 * @returns the moved pair; `selection` itself when a year would leave the list, or is not in it.
 */
function stepComparison(selection: ComparisonYearSelection, step: -1 | 1, yearList: number[]): YearSelection {
  const a = yearList.indexOf(selection.a);
  const b = yearList.indexOf(selection.b);
  if (a === -1 || b === -1) return selection;
  const movedA = yearList[a + step];
  const movedB = yearList[b + step];
  return movedA === undefined || movedB === undefined ? selection : { type: 'comparison', a: movedA, b: movedB };
}
