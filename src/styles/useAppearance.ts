import { useEffect, useLayoutEffect, useState } from 'react';
import { applyAppearance, initialAppearance, storeAppearance, systemDark } from './theme';
import type { Appearance } from './theme';

export function useAppearance(): { appearance: Appearance; setAppearance: (appearance: Appearance) => void } {
  const [appearance, setState] = useState<Appearance>(initialAppearance);
  useLayoutEffect(
    function applyBeforePaintSoNoOtherThemeShowsFirst() {
      applyAppearance(appearance);
    },
    [appearance],
  );
  useEffect(
    function followSystemThemeChangesAtOnce() {
      if (appearance.mode !== 'system') return;
      const system = systemDark();
      const follow = () => applyAppearance(appearance);
      system.addEventListener('change', follow);
      return () => system.removeEventListener('change', follow);
    },
    [appearance],
  );
  const setAppearance = (next: Appearance) => {
    storeAppearance(next);
    setState(next);
  };
  return { appearance, setAppearance };
}
