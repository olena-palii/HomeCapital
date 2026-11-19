import { describe, expect, it } from 'vitest';
import { refreshYearSelection, switchYearSelectionType } from '../../../src/layout/years';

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
