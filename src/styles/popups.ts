/**
 * Placement of popups (dropdown lists, tooltips) in px, set here once for every popup
 * ([user-interface.md 1.3](../../docs/design/user-interface.md#spacing)).
 */
export const popupSpacing = {
  /** Field to its dropdown list: XS. */
  listOffset: 4,
  /** Element to its tooltip: S. */
  tooltipOffset: 8,
  /** Least room between a popup and the edge of the window: S. */
  windowPadding: 8,
} as const;
