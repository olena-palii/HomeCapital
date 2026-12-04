import { describe, expect, it } from 'vitest';
import { refreshYearSelection, stepYearSelection, switchYearSelectionType } from '../../../src/layout/years';

const years = [2021, 2022, 2023];

describe('switchYearSelectionType', () => {
  it('keeps the selection when the page type stays the same', () => {
    expect(switchYearSelectionType({ type: 'data', year: 'all' }, 'data', years)).toEqual({
      type: 'data',
      year: 'all',
    });
    expect(switchYearSelectionType({ type: 'report', year: 2022 }, 'report', years)).toEqual({
      type: 'report',
      year: 2022,
    });
    expect(switchYearSelectionType({ type: 'comparison', a: 2021, b: 2023 }, 'comparison', years)).toEqual({
      type: 'comparison',
      a: 2021,
      b: 2023,
    });
  });

  it('Data → Report turns All into the latest year and keeps a year', () => {
    expect(switchYearSelectionType({ type: 'data', year: 'all' }, 'report', years)).toEqual({
      type: 'report',
      year: 2023,
    });
    expect(switchYearSelectionType({ type: 'data', year: 2022 }, 'report', years)).toEqual({
      type: 'report',
      year: 2022,
    });
  });

  it('Data or Report → Comparison compares the previous year with the selected one, All counting as the latest', () => {
    const comparison = (a: number, b: number) => ({ type: 'comparison', a, b });
    expect(switchYearSelectionType({ type: 'data', year: 2022 }, 'comparison', years)).toEqual(comparison(2021, 2022));
    expect(switchYearSelectionType({ type: 'data', year: 'all' }, 'comparison', years)).toEqual(comparison(2022, 2023));
    expect(switchYearSelectionType({ type: 'report', year: 2023 }, 'comparison', years)).toEqual(
      comparison(2022, 2023),
    );
  });

  it('→ Comparison with no earlier year compares the selected year with the next one', () => {
    expect(switchYearSelectionType({ type: 'report', year: 2021 }, 'comparison', years)).toEqual({
      type: 'comparison',
      a: 2021,
      b: 2022,
    });
  });

  it('→ Comparison with one year compares that year with itself', () => {
    expect(switchYearSelectionType({ type: 'data', year: 'all' }, 'comparison', [2025])).toEqual({
      type: 'comparison',
      a: 2025,
      b: 2025,
    });
  });

  it('Comparison → Data or Report selects the later compared year', () => {
    expect(switchYearSelectionType({ type: 'comparison', a: 2023, b: 2021 }, 'data', years)).toEqual({
      type: 'data',
      year: 2023,
    });
    expect(switchYearSelectionType({ type: 'comparison', a: 2021, b: 2022 }, 'report', years)).toEqual({
      type: 'report',
      year: 2022,
    });
  });

  it('Report → Data keeps the year', () => {
    expect(switchYearSelectionType({ type: 'report', year: 2022 }, 'data', years)).toEqual({
      type: 'data',
      year: 2022,
    });
  });
});

describe('refreshYearSelection', () => {
  it('keeps All and a year still in the list, and turns a year no longer in the list into the latest', () => {
    expect(refreshYearSelection({ type: 'data', year: 'all' }, [2022, 2023])).toEqual({ type: 'data', year: 'all' });
    expect(refreshYearSelection({ type: 'data', year: 2022 }, [2022, 2023])).toEqual({ type: 'data', year: 2022 });
    expect(refreshYearSelection({ type: 'data', year: 2021 }, [2022, 2023])).toEqual({ type: 'data', year: 2023 });
  });
});

describe('stepYearSelection', () => {
  it('moves a report or data year to the one before or after it in the list', () => {
    expect(stepYearSelection({ type: 'report', year: 2022 }, -1, years)).toEqual({ type: 'report', year: 2021 });
    expect(stepYearSelection({ type: 'report', year: 2022 }, 1, years)).toEqual({ type: 'report', year: 2023 });
    expect(stepYearSelection({ type: 'data', year: 2022 }, -1, years)).toEqual({ type: 'data', year: 2021 });
    expect(stepYearSelection({ type: 'data', year: 2022 }, 1, years)).toEqual({ type: 'data', year: 2023 });
  });

  it('on a data page goes round through All, which stands between the latest and the earliest year', () => {
    expect(stepYearSelection({ type: 'data', year: 2023 }, 1, years)).toEqual({ type: 'data', year: 'all' });
    expect(stepYearSelection({ type: 'data', year: 'all' }, 1, years)).toEqual({ type: 'data', year: 2021 });
    expect(stepYearSelection({ type: 'data', year: 2021 }, -1, years)).toEqual({ type: 'data', year: 'all' });
    expect(stepYearSelection({ type: 'data', year: 'all' }, -1, years)).toEqual({ type: 'data', year: 2023 });
  });

  it('on a report page keeps the same selection at either end of the list', () => {
    const earliest = { type: 'report', year: 2021 } as const;
    const latest = { type: 'report', year: 2023 } as const;
    expect(stepYearSelection(earliest, -1, years)).toBe(earliest);
    expect(stepYearSelection(latest, 1, years)).toBe(latest);
  });

  it('keeps a year that is not in the list', () => {
    const unknown = { type: 'data', year: 2019 } as const;
    const comparison = { type: 'comparison', a: 2019, b: 2022 } as const;
    expect(stepYearSelection(unknown, 1, years)).toBe(unknown);
    expect(stepYearSelection(comparison, 1, years)).toBe(comparison);
  });
});

describe('stepYearSelection on a comparison page', () => {
  const list = [2020, 2021, 2022, 2023, 2024, 2025];
  const pair = (a: number, b: number) => ({ type: 'comparison', a, b }) as const;

  it('moves both years by one, so neighbouring years are compared one pair after another', () => {
    expect(stepYearSelection(pair(2020, 2021), 1, list)).toEqual(pair(2021, 2022));
    expect(stepYearSelection(pair(2021, 2022), 1, list)).toEqual(pair(2022, 2023));
    expect(stepYearSelection(pair(2022, 2023), -1, list)).toEqual(pair(2021, 2022));
  });

  it('keeps the distance and the order of the years', () => {
    expect(stepYearSelection(pair(2020, 2023), 1, list)).toEqual(pair(2021, 2024));
    expect(stepYearSelection(pair(2023, 2022), 1, list)).toEqual(pair(2024, 2023));
    expect(stepYearSelection(pair(2022, 2022), -1, list)).toEqual(pair(2021, 2021));
  });

  it('keeps the same selection when a year would leave the list', () => {
    const first = pair(2020, 2021);
    const last = pair(2022, 2025);
    expect(stepYearSelection(first, -1, list)).toBe(first);
    expect(stepYearSelection(last, 1, list)).toBe(last);
    expect(stepYearSelection(last, -1, list)).toEqual(pair(2021, 2024));
  });

  it('keeps a pair of the earliest and the latest year, in either order', () => {
    const whole = pair(2020, 2025);
    const reversed = pair(2025, 2020);
    expect(stepYearSelection(whole, -1, list)).toBe(whole);
    expect(stepYearSelection(whole, 1, list)).toBe(whole);
    expect(stepYearSelection(reversed, -1, list)).toBe(reversed);
    expect(stepYearSelection(reversed, 1, list)).toBe(reversed);
  });

  it('with one year keeps the year compared with itself', () => {
    const only = pair(2025, 2025);
    expect(stepYearSelection(only, -1, [2025])).toBe(only);
    expect(stepYearSelection(only, 1, [2025])).toBe(only);
  });
});
