import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { DependencyList } from 'react';

export const panelWaitMs = 300;

const afterEffectsOfThisCommit = (run: () => void) => queueMicrotask(run);

export type PanelLoads = {
  begin: () => () => void;
  moving: boolean;
};

export const PanelLoadsContext = createContext<PanelLoads | null>(null);

export function usePanelReveal<K>(open: boolean, key?: K): { loads: PanelLoads; shown: boolean; ready: K | undefined } {
  const pending = useRef(0);
  const isOpen = useRef(open);
  const current = useRef(key);
  const [shown, setShown] = useState(false);
  const [ready, setReady] = useState(key);
  const [asked, setAsked] = useState(key);
  if (asked !== key) {
    setAsked(key);
    setReady(undefined);
  }
  if (!open && shown) setShown(false);
  useEffect(() => {
    isOpen.current = open;
    current.current = key;
  }, [open, key]);
  const begin = useMemo<PanelLoads['begin']>(
    () => () => {
      pending.current += 1;
      let done = false;
      return () => {
        if (done) return;
        done = true;
        pending.current -= 1;
        afterEffectsOfThisCommit(() => {
          if (!isOpen.current || pending.current > 0) return;
          setShown(true);
          setReady(current.current);
        });
      };
    },
    [],
  );
  const moving = open && ready !== key;
  const loads = useMemo<PanelLoads>(() => ({ begin, moving }), [begin, moving]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    afterEffectsOfThisCommit(() => {
      if (!live || pending.current > 0) return;
      setShown(true);
      setReady(key);
    });
    const timer = setTimeout(() => {
      setShown(true);
      setReady(key);
    }, panelWaitMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open, key]);
  return { loads, shown: open && shown, ready: open ? ready : undefined };
}

export function useHeldRecord<T extends { id: number }>(row: T | undefined, ready: number | undefined): T | undefined {
  const [held, setHeld] = useState(row);
  const fresh = row !== undefined && (row.id === ready || held === undefined);
  if (fresh && held !== row) setHeld(row);
  if (row === undefined && held !== undefined) setHeld(undefined);
  return row === undefined ? undefined : fresh ? row : held;
}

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
  const [heldWhileMoving, setHeldWhileMoving] = useState(state);
  const moving = panel?.moving ?? false;
  if (!moving && heldWhileMoving !== state) setHeldWhileMoving(state);
  const begin = panel?.begin;
  useEffect(() => {
    if (key === undefined) return;
    let current = true;
    const done = begin?.();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loads again on key and deps only: load is new on every render
  }, [key, begin, ...deps]);
  const visible = moving ? heldWhileMoving : state;
  return { data: visible?.data, loaded: key !== undefined && visible?.key === key };
}
