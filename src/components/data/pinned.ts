/**
 * Classes of what stays at the top of the body of a dialog, over what scrolls under it: the record a chooser looks
 * for and its search. Only in a window 560px high and more, which has room for it and for a card of the list. The
 * block covers the padding of the body above it, and takes `bg-surface` and its own bottom padding from the caller.
 */
export const PINNED =
  '[@media(min-height:560px)]:sticky [@media(min-height:560px)]:-top-4 [@media(min-height:560px)]:z-10 [@media(min-height:560px)]:-mt-4 [@media(min-height:560px)]:pt-4';
