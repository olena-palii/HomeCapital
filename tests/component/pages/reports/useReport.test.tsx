import { describe, expect, it } from 'vitest';
import { render, renderHook } from 'vitest-browser-react';
import type { Result } from '@services';
import { useReport } from '../../../../src/pages/reports/useReport';
import type { Report, ReportLoaders } from '../../../../src/pages/reports/useReport';
import { installFakeApi } from '../../fake-api';

type Summary = { rows: string[] };

/** A promise the test resolves when it wants the call to answer. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const hasNoRows = (data: Summary) => data.rows.length === 0;

/**
 * Renders `useReport` with deps the test changes: `update(deps)` renders it again with them.
 * @param deps - the first deps.
 * @param loaders - the loaders of every render.
 */
async function mount<T extends Record<string, unknown>>(deps: unknown[], loaders: ReportLoaders<T>) {
  const out: { current?: Report<T> } = {};
  function Probe({ deps }: { deps: unknown[] }) {
    out.current = useReport(deps, loaders);
    return null;
  }
  const screen = await render(<Probe deps={deps} />);
  return {
    report: () => out.current!,
    update: (next: unknown[]) => screen.rerender(<Probe deps={next} />),
    unmount: () => screen.unmount(),
  };
}

describe('useReport', () => {
  it('every call is loading at first, then ready with the data of its call', async () => {
    installFakeApi({});
    const summary = deferred<Result<Summary>>();
    const history = deferred<Result<number[]>>();
    const { result } = await renderHook(() =>
      useReport([2025, 'EUR'], {
        summary: { load: () => summary.promise, isEmpty: hasNoRows },
        history: { load: () => history.promise, isEmpty: (data: number[]) => data.length === 0 },
      }),
    );

    expect(result.current.data).toEqual({ summary: { status: 'loading' }, history: { status: 'loading' } });
    summary.resolve(ok({ rows: ['Bills'] }));
    history.resolve(ok([1, 2]));
    await expect
      .poll(() => result.current.data)
      .toEqual({
        summary: { status: 'ready', data: { rows: ['Bills'] } },
        history: { status: 'ready', data: [1, 2] },
      });
  });

  it('is firstLoad until every call has answered once, and not again on a reload', async () => {
    installFakeApi({});
    const summary = deferred<Result<Summary>>();
    const history = deferred<Result<number[]>>();
    const { report, update } = await mount([2025, 'EUR'], {
      summary: { load: () => summary.promise, isEmpty: hasNoRows },
      history: { load: () => history.promise, isEmpty: (data: number[]) => data.length === 0 },
    });

    expect(report().firstLoad).toBe(true);
    summary.resolve(ok({ rows: ['Bills'] }));
    await expect.poll(() => report().data.summary.status).toBe('ready');
    expect(report().firstLoad).toBe(true);
    history.reject(new Error('failed'));
    await expect.poll(() => report().firstLoad).toBe(false);
    await update([2024, 'EUR']);
    expect(report().firstLoad).toBe(false);
  });

  it('a call whose data isEmpty is empty', async () => {
    installFakeApi({});
    const { result } = await renderHook(() =>
      useReport([2025, 'EUR'], {
        summary: { load: () => Promise.resolve(ok<Summary>({ rows: [] })), isEmpty: hasNoRows },
      }),
    );

    await expect.poll(() => result.current.data).toEqual({ summary: { status: 'empty' } });
  });

  it('a call answering ok: false is error, and so is a call that rejects', async () => {
    installFakeApi({});
    const { result } = await renderHook(() =>
      useReport([2025, 'EUR'], {
        summary: { load: () => Promise.resolve<Result<Summary>>({ ok: false, issues: [] }), isEmpty: hasNoRows },
        monthly: { load: () => Promise.reject(new Error('IPC failed')), isEmpty: hasNoRows },
      }),
    );

    await expect
      .poll(() => result.current.data)
      .toEqual({ summary: { status: 'error' }, monthly: { status: 'error' } });
  });

  it('a change of deps loads every call again, each loading with the data shown before', async () => {
    installFakeApi({});
    const answers = [ok<Summary>({ rows: ['Bills'] }), ok<Summary>({ rows: ['Rent'] })];
    let calls = 0;
    const second = deferred<Result<Summary>>();
    const { report, update } = await mount([2025, 'EUR'], {
      summary: { load: () => (calls++ === 0 ? Promise.resolve(answers[0]) : second.promise), isEmpty: hasNoRows },
    });
    await expect.poll(() => report().data.summary).toEqual({ status: 'ready', data: { rows: ['Bills'] } });

    await update([2026, 'EUR']);
    expect(calls).toBe(2);
    expect(report().data.summary).toEqual({ status: 'loading', previous: { rows: ['Bills'] } });
    second.resolve(answers[1]);
    await expect.poll(() => report().data.summary).toEqual({ status: 'ready', data: { rows: ['Rent'] } });
  });

  it('a call that was empty or error reloads without previous', async () => {
    installFakeApi({});
    // The first load answers at once; the second never does.
    let reloading = false;
    const later = new Promise<Result<Summary>>(() => {});
    const { report, update } = await mount([2025, 'EUR'], {
      summary: { load: () => (reloading ? later : Promise.resolve(ok<Summary>({ rows: [] }))), isEmpty: hasNoRows },
      monthly: { load: () => (reloading ? later : Promise.reject(new Error('IPC failed'))), isEmpty: hasNoRows },
    });
    await expect.poll(() => report().data).toEqual({ summary: { status: 'empty' }, monthly: { status: 'error' } });

    reloading = true;
    await update([2026, 'EUR']);
    expect(report().data).toEqual({ summary: { status: 'loading' }, monthly: { status: 'loading' } });
  });

  it('when deps change twice quickly, only the answer to the latest load is shown, even when an earlier one arrives later', async () => {
    installFakeApi({});
    const answers = [deferred<Result<Summary>>(), deferred<Result<Summary>>(), deferred<Result<Summary>>()];
    let calls = 0;
    const { report, update } = await mount([2025, 'EUR'], {
      summary: { load: () => answers[calls++].promise, isEmpty: hasNoRows },
    });
    await update([2024, 'EUR']);
    await update([2023, 'EUR']);

    answers[2].resolve(ok({ rows: ['2023'] }));
    await expect.poll(() => report().data.summary).toEqual({ status: 'ready', data: { rows: ['2023'] } });
    answers[0].resolve(ok({ rows: ['2025'] }));
    answers[1].resolve(ok({ rows: ['2024'] }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(report().data.summary).toEqual({ status: 'ready', data: { rows: ['2023'] } });
  });

  it('a new loaders object with the same deps loads nothing; a change of deps loads with the loaders of that render', async () => {
    installFakeApi({});
    const years: number[] = [];
    function Probe({ year }: { year: number }) {
      useReport([year, 'EUR'], {
        summary: {
          load: () => {
            years.push(year);
            return Promise.resolve(ok<Summary>({ rows: [String(year)] }));
          },
          isEmpty: hasNoRows,
        },
      });
      return null;
    }
    const screen = await render(<Probe year={2025} />);
    await expect.poll(() => years).toEqual([2025]);

    await screen.rerender(<Probe year={2025} />);
    await screen.rerender(<Probe year={2026} />);
    await expect.poll(() => years).toEqual([2025, 2026]);
  });

  it('what a call answered is kept for the current deps also when it is empty, through a refresh, and not after it fails', async () => {
    installFakeApi({});
    let answer: Result<Summary> = ok({ rows: [] });
    let hold: Promise<void> = Promise.resolve();
    const { report, update } = await mount([2025], {
      summary: { load: () => hold.then(() => answer), isEmpty: hasNoRows },
    });
    await expect.poll(() => report().data.summary).toEqual({ status: 'empty' });
    expect(report().answered).toEqual({ summary: { rows: [] } });

    // A refresh keeps it until the new answer; a change of deps drops it at once.
    const gate = deferred<void>();
    hold = gate.promise;
    report().refresh();
    await expect.poll(() => report().data.summary).toEqual({ status: 'loading' });
    expect(report().answered).toEqual({ summary: { rows: [] } });
    await update([2026]);
    expect(report().answered).toEqual({});

    answer = { ok: false, issues: [{ message: 'No rate' }] };
    gate.resolve();
    await expect.poll(() => report().data.summary).toEqual({ status: 'error' });
    expect(report().answered).toEqual({});
  });

  it('the step before a load runs once and every loader of that load gets its result', async () => {
    installFakeApi({});
    let steps = 0;
    const before = () => {
      steps += 1;
      return Promise.resolve(`step ${steps}`);
    };
    function Probe({ deps }: { deps: unknown[] }) {
      const report = useReport(
        deps,
        {
          summary: { load: (step: string) => Promise.resolve(ok<Summary>({ rows: [step] })), isEmpty: hasNoRows },
          history: {
            load: (step: string) => Promise.resolve(ok([step])),
            isEmpty: (data: string[]) => data.length === 0,
          },
        },
        before,
      );
      return <p>{JSON.stringify(report.data)}</p>;
    }
    const screen = await render(<Probe deps={[2025]} />);
    const ready = (step: string) =>
      JSON.stringify({
        summary: { status: 'ready', data: { rows: [step] } },
        history: { status: 'ready', data: [step] },
      });

    await expect.element(screen.getByText(ready('step 1'))).toBeVisible();
    expect(steps).toBe(1);

    await screen.rerender(<Probe deps={[2026]} />);
    await expect.element(screen.getByText(ready('step 2'))).toBeVisible();
    expect(steps).toBe(2);
  });

  it('when the step before a load fails, every call of the load is error', async () => {
    installFakeApi({});
    const { result } = await renderHook(() =>
      useReport(
        [2025],
        { summary: { load: () => Promise.resolve(ok<Summary>({ rows: ['Bills'] })), isEmpty: hasNoRows } },
        () => Promise.reject(new Error('no years')),
      ),
    );
    await expect.poll(() => result.current.data).toEqual({ summary: { status: 'error' } });
  });

  it('onDataChanged makes the report stale and loads nothing, however many events come', async () => {
    const api = installFakeApi({});
    let calls = 0;
    const { report } = await mount([2025, 'EUR'], {
      summary: { load: () => (calls++, Promise.resolve(ok<Summary>({ rows: ['Bills'] }))), isEmpty: hasNoRows },
    });
    await expect.poll(() => report().data.summary.status).toBe('ready');
    expect(report().stale).toBe(false);

    api.emitDataChanged();
    api.emitDataChanged();
    api.emitDataChanged();
    await expect.poll(() => report().stale).toBe(true);
    expect(calls).toBe(1);
    expect(report().data.summary).toEqual({ status: 'ready', data: { rows: ['Bills'] } });
  });

  it('refresh loads every call again, with the data shown before, and clears stale', async () => {
    const api = installFakeApi({});
    let calls = 0;
    const second = deferred<Result<Summary>>();
    const { report } = await mount([2025, 'EUR'], {
      summary: {
        load: () => (calls++ === 0 ? Promise.resolve(ok<Summary>({ rows: ['Bills'] })) : second.promise),
        isEmpty: hasNoRows,
      },
    });
    await expect.poll(() => report().data.summary.status).toBe('ready');
    api.emitDataChanged();
    await expect.poll(() => report().stale).toBe(true);

    report().refresh();
    await expect.poll(() => report().stale).toBe(false);
    expect(calls).toBe(2);
    expect(report().data.summary).toEqual({ status: 'loading', previous: { rows: ['Bills'] } });
    second.resolve(ok({ rows: ['Bills', 'Rent'] }));
    await expect.poll(() => report().data.summary).toEqual({ status: 'ready', data: { rows: ['Bills', 'Rent'] } });
  });

  it('a change of deps clears stale', async () => {
    const api = installFakeApi({});
    const { report, update } = await mount([2025, 'EUR'], {
      summary: { load: () => Promise.resolve(ok<Summary>({ rows: ['Bills'] })), isEmpty: hasNoRows },
    });
    api.emitDataChanged();
    await expect.poll(() => report().stale).toBe(true);

    await update([2025, 'USD']);
    expect(report().stale).toBe(false);
  });

  it('after unmount it no longer listens to onDataChanged, and an answer that arrives later changes nothing', async () => {
    installFakeApi({});
    // Counts the listeners the hook keeps on the event.
    const subscribe = window.api.onDataChanged.bind(window.api);
    let listening = 0;
    window.api.onDataChanged = (cb) => {
      listening += 1;
      const off = subscribe(cb);
      return () => {
        listening -= 1;
        off();
      };
    };
    const answer = deferred<Result<Summary>>();
    let shown = 0;
    function Probe() {
      const report = useReport([2025, 'EUR'], { summary: { load: () => answer.promise, isEmpty: hasNoRows } });
      if (report.data.summary.status !== 'loading') shown += 1;
      return null;
    }
    const screen = await render(<Probe />);
    await expect.poll(() => listening).toBe(1);

    await screen.unmount();
    expect(listening).toBe(0);
    answer.resolve(ok({ rows: ['Bills'] }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(shown).toBe(0);
  });
});
