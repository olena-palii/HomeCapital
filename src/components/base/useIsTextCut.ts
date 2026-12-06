import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

/**
 * Whether the text of an element is cut, kept up to date as the element resizes.
 * @param ref - the element with `truncate` or `line-clamp-*`.
 * @param text - its text, so a new text is measured again.
 */
export function useIsTextCut(ref: RefObject<HTMLElement | null>, text: string): boolean {
  const [truncated, setTruncated] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () =>
      setTruncated(element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, text]);
  return truncated;
}
