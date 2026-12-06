import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { DependencyList } from 'react';

/** How long a panel opened from closed waits for its sections before it shows without them. */
export const panelWaitMs = 300;

/** What the loads of the sections of a details panel tell the panel. */
export type PanelLoads = {
  /** Marks a load as started; the function it returns marks it as done, once. */
  begin: () => () => void;
};

/** The loads of the open details panel; outside a panel, loads tell no one. */
export const PanelLoadsContext = createContext<PanelLoads | null>(null);

/**
 * Whether a details panel is shown (user-interface.md 4.1, Details Panel). A panel opened from closed is kept unseen
 * until every section of it loaded what it shows, so it opens whole and nothing jumps in after; when they take longer
 * than 300 ms it shows without them. Moving to another record keeps it shown.
 * @param open - whether the panel is open, seen or not.
 * @returns the loads to give the sections of the panel, and whether it is shown.
 */
export function usePanelReveal(open: boolean): { loads: PanelLoads; shown: boolean } {
  const pending = useRef(0);
  const isOpen = useRef(open);
  const [shown, setShown] = useState(false);
  if (!open && shown) setShown(false);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);
  const loads = useMemo<PanelLoads>(
    () => ({
      begin: () => {
        pending.current += 1;
        let done = false;
        return () => {
          if (done) return;
          done = true;
          pending.current -= 1;
          // After the effects of this render: a load ended by its cleanup may be followed by the next one, which
          // starts in the same commit; a closed panel shows nothing.
          queueMicrotask(() => isOpen.current && pending.current === 0 && setShown(true));
        };
      },
    }),
    [],
  );
  useEffect(() => {
    if (!open) return;
    let live = true;
    // After the sections started their loads in the effects of this render: a panel that waits for nothing shows.
    queueMicrotask(() => live && pending.current === 0 && setShown(true));
    const timer = setTimeout(() => setShown(true), panelWaitMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open]);
  return { loads, shown: open && shown };
}

/**
 * Loads what a section of a details panel shows of a record, and tells the panel, which opens once it is loaded.
 * What was loaded for the record before stays until that of the new record loads, so the section never empties and
 * fills again as the panel moves from record to record.
 * @param key - the record, such as its id; `undefined` loads nothing and forgets what was loaded.
 * @param load - loads it; a failed load leaves nothing.
 * @param deps - anything else that loads it again when it changes, such as the answer of the list.
 * @param loads - the panel to tell, for the page that holds the panel itself; by default the panel around the section.
 * @returns what was loaded, and whether it is that of `key`.
 */
export function usePanelLoad<T>(
  key: number | string | undefined,
  load: () => Promise<T>,
  deps: DependencyList = [],
  loads?: PanelLoads,
): { data: T | undefined; loaded: boolean } {
  const around = useContext(PanelLoadsContext);
  const panel = loads ?? around;
  const [state, setState] = useState<{ key: number | string; data: T | undefined }>();
  if (key === undefined && state) setState(undefined);
  useEffect(() => {
    if (key === undefined) return;
    let current = true;
    const done = panel?.begin();
    void Promise.resolve()
      .then(load)
      .then(
        (data) => current && setState({ key, data }),
        () => current && setState({ key, data: undefined }),
      )
      .finally(() => done?.());
    return () => {
      current = false;
      done?.();
    };
    // The load of the key, again whenever anything in `deps` changes; `load` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, panel, ...deps]);
  return { data: state?.data, loaded: key !== undefined && state?.key === key };
}
