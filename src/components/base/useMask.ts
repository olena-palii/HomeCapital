import { useLayoutEffect, useRef } from 'react';
import type { ChangeEvent } from 'react';

export function useMask(mask: (text: string) => string, value: string, onChange: (value: string) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    ref.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const { value: typed, selectionStart } = event.target;
    const at = mask(typed.slice(0, selectionStart ?? typed.length)).length;
    const kept = mask(typed);
    if (kept === value) {
      event.target.value = kept;
      event.target.setSelectionRange(at, at);
      return;
    }
    caret.current = at;
    onChange(kept);
  };

  return { ref, onChange: change };
}
