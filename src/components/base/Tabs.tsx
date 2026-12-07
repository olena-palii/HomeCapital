import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Tabs as RadixTabs } from 'radix-ui';
import { classes, focusRingInside } from '../../styles/classes';

export type TabTone = 'warning' | 'success' | 'neutral';

export type Tab<V extends string> = {
  value: V;
  label: string;
  icon?: LucideIcon;
  /** Optional semantic color for the tab label, icon, and active underline. */
  tone?: TabTone;
};

export type TabsProps<V extends string> = {
  /** Accessible name of the tab list. */
  label: string;
  value: V;
  onChange: (value: V) => void;
  tabs: readonly Tab<V>[];
  /** Content of the active tab; when the tabs are given a height, it fills the rest of it. */
  children: ReactNode;
  /** `stretch` (default) divides the full width evenly; `start` packs tabs on the left so they stay visible beside a right-side details panel. */
  align?: 'stretch' | 'start';
  /** Layout only. */
  className?: string;
  /** Optional class name for the tab list. */
  listClassName?: string;
};

const tabBase = classes(
  'font-label -mb-px flex min-w-fit cursor-pointer items-center justify-center gap-2 whitespace-nowrap border-b-2 border-transparent px-4 py-3',
  focusRingInside,
);

const tabTones: Record<TabTone | 'default', string> = {
  default: 'text-text-muted data-[state=active]:border-primary data-[state=active]:text-heading',
  warning:
    'text-warning-text opacity-75 hover:opacity-100 data-[state=active]:border-warning-medium data-[state=active]:opacity-100',
  success:
    'text-success-text opacity-75 hover:opacity-100 data-[state=active]:border-success data-[state=active]:opacity-100',
  neutral:
    'text-text-muted opacity-80 hover:opacity-100 data-[state=active]:border-border-strong data-[state=active]:text-text data-[state=active]:opacity-100',
};

/** Row of tabs above the content of the active one ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function Tabs<V extends string>({
  label,
  value,
  onChange,
  tabs,
  children,
  align = 'stretch',
  className,
  listClassName,
}: TabsProps<V>) {
  return (
    <RadixTabs.Root
      value={value}
      onValueChange={(v) => onChange(v as V)}
      className={classes('flex flex-col', className)}
    >
      <RadixTabs.List aria-label={label} className={classes('flex border-b border-border', listClassName)}>
        {tabs.map(({ value: tab, label: name, icon: Icon, tone }) => (
          <RadixTabs.Trigger
            key={tab}
            value={tab}
            // Radix focuses the tab from script on mouse down, which the browser may show with the keyboard focus
            // ring; focusing it first without the ring keeps the ring for the keyboard only.
            onMouseDown={(event) => event.currentTarget.focus({ focusVisible: false })}
            className={classes(tabBase, align === 'stretch' && 'flex-1', tabTones[tone ?? 'default'])}
          >
            {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
            <span>{name}</span>
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {/*
        Takes the rest of the height the tabs are given, so the content can scroll inside it. Tab goes from the active
        tab straight to the controls of the content, not to the panel itself.
      */}
      <RadixTabs.Content value={value} tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
        {children}
      </RadixTabs.Content>
    </RadixTabs.Root>
  );
}
