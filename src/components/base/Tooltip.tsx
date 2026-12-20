import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { Tooltip as RadixTooltip } from 'radix-ui';
import { classes, tooltipBox } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';

export type TooltipProps = {
  content: ReactNode;
  children: ReactElement;
  disabled?: boolean;
};

let lastActionWasTab = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event) => (lastActionWasTab = event.key === 'Tab'), true);
  window.addEventListener('pointerdown', () => (lastActionWasTab = false), true);
}

export function Tooltip({ content, children, disabled }: TooltipProps) {
  const [openAlwaysControlled, setOpen] = useState(false);
  return (
    <RadixTooltip.Provider delayDuration={300}>
      <RadixTooltip.Root open={openAlwaysControlled && !disabled} onOpenChange={setOpen}>
        <RadixTooltip.Trigger
          asChild
          onFocus={(event) => {
            const wrappedControlKeepsItsOwnOnFocus = disabled;
            const focusNotMovedByTab = !lastActionWasTab;

            if (!wrappedControlKeepsItsOwnOnFocus && focusNotMovedByTab) event.preventDefault();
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
