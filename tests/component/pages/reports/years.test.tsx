import { describe, expect, it } from 'vitest';
import type { YearPeriod } from '@services';
import { reportYears } from '../../../../src/pages/reports/years';
import { installFakeApi } from '../../fake-api';

const list: YearPeriod[] = [
  { year: 2023, from: '2023-06-01', to: '2023-12-31' },
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-11-22' },
];

describe('reportYears', () => {
  it('gives the period of the year as the year list has it, and the first and last year of the list as the range', async () => {
    installFakeApi({ years: { list: () => Promise.resolve(list) } });

    expect(await reportYears(2025)).toEqual({
      period: { year: 2025, from: '2025-01-01', to: '2025-11-22' },
      range: { from: 2023, to: 2025 },
      latestPeriod: { year: 2025, from: '2025-01-01', to: '2025-11-22' },
    });
  });

  it('a year not in the list gives its calendar year; an empty list gives the year for both ends of the range', async () => {
    installFakeApi({ years: { list: () => Promise.resolve(list) } });
    expect((await reportYears(2026)).period).toEqual({ year: 2026, from: '2026-01-01', to: '2026-12-31' });
    expect((await reportYears(2024)).latestPeriod).toEqual({ year: 2025, from: '2025-01-01', to: '2025-11-22' });

    installFakeApi({ years: { list: () => Promise.resolve([]) } });
    expect(await reportYears(2026)).toEqual({
      period: { year: 2026, from: '2026-01-01', to: '2026-12-31' },
      range: { from: 2026, to: 2026 },
      latestPeriod: { year: 2026, from: '2026-01-01', to: '2026-12-31' },
    });
  });

  it('reads the year list again on every call', async () => {
    let current = list;
    installFakeApi({ years: { list: () => Promise.resolve(current) } });
    expect((await reportYears(2025)).range).toEqual({ from: 2023, to: 2025 });

    current = [...list, { year: 2026, from: '2026-01-01', to: '2026-01-15' }];
    expect(await reportYears(2026)).toEqual({
      period: { year: 2026, from: '2026-01-01', to: '2026-01-15' },
      range: { from: 2023, to: 2026 },
      latestPeriod: { year: 2026, from: '2026-01-01', to: '2026-01-15' },
    });
  });
});
