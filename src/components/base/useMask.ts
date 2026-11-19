import { useLayoutEffect, useRef } from 'react';
import type { ChangeEvent } from 'react';

/**
 * Keeps a text field to what `mask` allows, typed or pasted, with the caret where the user types.
 * @param mask - the text to keep of what is in the field.
 * @param value - the value of the field.
 * @param onChange - gets the masked text when it changes.
 * @returns the ref and the change handler of the input.
 */
export function useMask(mask: (text: string) => string, value: string, onChange: (value: string) => void) {
  const ref = useRef<HTMLInputElement>(null);
  // Where the caret goes after the next render: React writes the masked value back, which moves it to the end.
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    ref.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const { value: typed, selectionStart } = event.target;
    // The caret stays after what is kept of the text before it.
    const at = mask(typed.slice(0, selectionStart ?? typed.length)).length;
    const kept = mask(typed);
    if (kept === value) {
      // Nothing changes, so there is no render: put the text and the caret back here.
      event.target.value = kept;
      event.target.setSelectionRange(at, at);
      return;
    }
    caret.current = at;
    onChange(kept);
  };

  return { ref, onChange: change };
}
