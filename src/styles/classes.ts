export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

export function classes(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

export const focusRingInside = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

export const tooltipBox = 'font-caption rounded-sm bg-primary px-3 py-2 text-on-primary shadow-lg';
