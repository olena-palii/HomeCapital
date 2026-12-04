import { useEffect, useLayoutEffect, useState } from 'react';
import { applyAppearance, initialAppearance, storeAppearance, systemDark } from './theme';
import type { Appearance } from './theme';

/**
 * The appearance of the app and its change (user-interface.md 3.5), for the header of the app and of the gallery.
 * @returns the appearance shown, and `setAppearance`, which shows another one and keeps the choice.
 */
export function useAppearance(): { appearance: Appearance; setAppearance: (appearance: Appearance) => void } {
  const [appearance, setState] = useState<Appearance>(initialAppearance);
  // Before the first paint, so the app never shows in another theme first.
  useLayoutEffect(() => applyAppearance(appearance), [appearance]);
  // While the app follows the system, a change of the system's theme shows at once.
  useEffect(() => {
    if (appearance.mode !== 'system') return;
    const system = systemDark();
    const follow = () => applyAppearance(appearance);
    system.addEventListener('change', follow);
    return () => system.removeEventListener('change', follow);
  }, [appearance]);
  const setAppearance = (next: Appearance) => {
    storeAppearance(next);
    setState(next);
  };
  return { appearance, setAppearance };
}
