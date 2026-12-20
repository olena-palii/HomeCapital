export type PageType = 'data' | 'report' | 'comparison';
export type DataYearSelection = { type: 'data'; year: number | 'all' };
export type YearSelection =
  DataYearSelection | { type: 'report'; year: number } | { type: 'comparison'; a: number; b: number };

export function switchYearSelectionType(
  selection: YearSelection,
  pageType: PageType,
  yearList: number[],
): YearSelection {
  if (selection.type === pageType) return selection;
  const latest = yearList[yearList.length - 1];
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

export function refreshYearSelection(selection: DataYearSelection, yearList: number[]): DataYearSelection {
  if (selection.year === 'all' || yearList.includes(selection.year)) return selection;
  return { type: 'data', year: yearList[yearList.length - 1] };
}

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

function stepComparison(selection: ComparisonYearSelection, step: -1 | 1, yearList: number[]): YearSelection {
  const a = yearList.indexOf(selection.a);
  const b = yearList.indexOf(selection.b);
  if (a === -1 || b === -1) return selection;
  const movedA = yearList[a + step];
  const movedB = yearList[b + step];
  return movedA === undefined || movedB === undefined ? selection : { type: 'comparison', a: movedA, b: movedB };
}
