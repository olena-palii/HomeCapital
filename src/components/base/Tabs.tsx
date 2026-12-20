import type { MouseEvent, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Tabs as RadixTabs } from 'radix-ui';
import { classes, focusRingInside } from '../../styles/classes';

export type TabTone = 'warning' | 'success' | 'neutral';

export type Tab<V extends string> = {
  value: V;
  label: string;
  icon?: LucideIcon;
  tone?: TabTone;
};

export type TabsProps<V extends string> = {
  label: string;
  value: V;
  onChange: (value: V) => void;
  tabs: readonly Tab<V>[];
  children: ReactNode;
  align?: 'stretch' | 'start';
  className?: string;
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

const focusBeforeRadixSoRingStaysForKeyboard = (event: MouseEvent<HTMLButtonElement>) =>
  event.currentTarget.focus({ focusVisible: false });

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
            onMouseDown={focusBeforeRadixSoRingStaysForKeyboard}
            className={classes(tabBase, align === 'stretch' && 'flex-1', tabTones[tone ?? 'default'])}
          >
            {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
            <span>{name}</span>
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      <RadixTabs.Content value={value} tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
        {children}
      </RadixTabs.Content>
    </RadixTabs.Root>
  );
}
