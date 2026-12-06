import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { Tooltip as RadixTooltip } from 'radix-ui';
import { classes, tooltipBox } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';

export type TooltipProps = {
  /** What the tooltip shows. */
  content: ReactNode;
  /** The element that shows the tooltip on hover and when Tab moves the focus to it; it must accept a ref. */
  children: ReactElement;
  /** Never show the tooltip, for example while a label is not cut. */
  disabled?: boolean;
};

/** Whether the last thing the user did was press Tab: only then a focused element shows its tooltip. */
let tabbing = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event) => (tabbing = event.key === 'Tab'), true);
  window.addEventListener('pointerdown', () => (tabbing = false), true);
}

/** Tooltip above the element, or below when there is no room ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function Tooltip({ content, children, disabled }: TooltipProps) {
  // Always controlled: switching `open` between a value and undefined would make Radix warn.
  const [open, setOpen] = useState(false);
  return (
    <RadixTooltip.Provider delayDuration={300}>
      <RadixTooltip.Root open={open && !disabled} onOpenChange={setOpen}>
        <RadixTooltip.Trigger
          asChild
          // Focus that Tab did not move, such as the focus a closed dialog gives back to its button, shows nothing.
          // Skip when disabled so wrapping interactive controls (such as Select.Item) never blocks their own onFocus.
          onFocus={(event) => {
            if (!disabled && !tabbing) event.preventDefault();
          }}
        >
          {children}
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side="top"
            sideOffset={popupSpacing.tooltipOffset}
            collisionPadding={popupSpacing.windowPadding}
            className={classes(tooltipBox, 'z-50 max-w-xs')}
          >
            {content}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}
