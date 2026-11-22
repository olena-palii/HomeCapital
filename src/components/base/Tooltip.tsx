import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { Tooltip as RadixTooltip } from 'radix-ui';
import { classes, tooltipBox } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';

export type TooltipProps = {
  /** What the tooltip shows. */
  content: ReactNode;
  /** The element that shows the tooltip on hover; it must accept a ref, such as a DOM element. */
  children: ReactElement;
  /** Never show the tooltip, for example while a label is not cut. */
  disabled?: boolean;
};

/** Tooltip above the element, or below when there is no room ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function Tooltip({ content, children, disabled }: TooltipProps) {
  // Always controlled: switching `open` between a value and undefined would make Radix warn.
  const [open, setOpen] = useState(false);
  return (
    <RadixTooltip.Provider delayDuration={300}>
      <RadixTooltip.Root open={open && !disabled} onOpenChange={setOpen}>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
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
