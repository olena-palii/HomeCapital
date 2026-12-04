import { useId, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { FieldFrame } from './FieldFrame';
import { Tooltip } from './Tooltip';
import { fieldBorder, fieldDisabled } from './field-styles';
import type { FieldProps } from './FieldFrame';

/** An icon an `IconField` offers. */
export type IconChoice<T extends string = string> = {
  value: T;
  /** Names the icon: its accessible name, its tooltip, and what the search matches. */
  label: string;
  icon: LucideIcon;
  /** Other words the search finds the icon by. */
  keywords?: readonly string[];
};

/** A named group of the icons an `IconField` offers. */
export type IconGroup<T extends string = string> = {
  name: string;
  /** The icon of its chip. */
  icon: LucideIcon;
  choices: readonly IconChoice<T>[];
};

export type IconFieldProps<T extends string> = Omit<FieldProps, 'error' | 'info'> & {
  /** The value of the chosen icon. */
  value: T;
  onChange: (value: T) => void;
  /** The icons, by group; an icon may stand in several groups. */
  groups: readonly IconGroup<T>[];
};

/**
 * The groups a search shows: an icon whose label, keyword, or group name contains the text, ignoring case, once, in the
 * first group it matches in; a group without such icons is left out. Without a search, every group whole.
 * @param groups - every group.
 * @param search - what the user typed.
 * @returns the groups to show.
 */
function searchGroups<T extends string>(groups: readonly IconGroup<T>[], search: string): IconGroup<T>[] {
  const text = search.trim().toLowerCase();
  if (!text) return [...groups];
  const seen = new Set<T>();
  return groups
    .map((group) => {
      const inName = group.name.toLowerCase().includes(text);
      const choices = group.choices.filter((choice) => {
        const words = [choice.label, ...(choice.keywords ?? [])];
        if (seen.has(choice.value) || !(inName || words.some((word) => word.toLowerCase().includes(text))))
          return false;
        seen.add(choice.value);
        return true;
      });
      return { ...group, choices };
    })
    .filter((group) => group.choices.length > 0);
}

/**
 * Icon field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields): a button that shows
 * the chosen icon and opens a grid of every icon, by group.
 */
export function IconField<T extends string>({
  label,
  required,
  disabled,
  'aria-label': name,
  value,
  onChange,
  groups,
}: IconFieldProps<T>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const shown = searchGroups(groups, search);
  const chosen = groups.flatMap((group) => group.choices).find((choice) => choice.value === value);
  // The group whose chip is marked: the one at the top of the grid.
  const [active, setActive] = useState<string>();
  const gridRef = useRef<HTMLDivElement>(null);
  // A chip that scrolled the grid keeps its mark until the user scrolls: the last groups never reach the top.
  const pinned = useRef(false);
  const pick = (next: T) => {
    onChange(next);
    setOpen(false);
  };
  const sectionOf = (group: string) =>
    gridRef.current?.querySelector<HTMLElement>(`[data-group="${CSS.escape(group)}"]`) ?? null;
  const markTop = () => {
    const grid = gridRef.current;
    if (!grid || pinned.current) return;
    const sections = [...grid.querySelectorAll<HTMLElement>('[data-group]')];
    const top = sections.filter((section) => section.offsetTop <= grid.scrollTop + 1).pop() ?? sections[0];
    setActive(top?.dataset.group);
  };
  const jumpTo = (group: string) => {
    const section = sectionOf(group);
    if (!gridRef.current || !section) return;
    pinned.current = true;
    gridRef.current.scrollTop = section.offsetTop;
    setActive(group);
  };
  const unpin = () => {
    pinned.current = false;
  };
  // Whether the grid of the open popup was scrolled to the chosen icon yet.
  const placed = useRef(false);
  /** Takes the grid when the popup mounts it, and scrolls it to the chosen icon, in the first group that has it. */
  const attachGrid = (grid: HTMLDivElement | null) => {
    gridRef.current = grid;
    if (!grid || placed.current) return;
    placed.current = true;
    pinned.current = false;
    const group = groups.find((g) => g.choices.some((choice) => choice.value === value)) ?? groups[0];
    const section = group && sectionOf(group.name);
    const icon = section?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (section) {
      const bottom = icon ? icon.offsetTop + icon.offsetHeight : 0;
      grid.scrollTop = Math.max(section.offsetTop, bottom - grid.clientHeight + 4);
    }
    markTop();
  };
  return (
    <FieldFrame label={label} required={required}>
      {(control) => (
        <Popover.Root
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            // The grid opens with every icon, on the chosen one.
            if (next) {
              setSearch('');
              placed.current = false;
            }
          }}
        >
          <Popover.Trigger asChild>
            <button
              type="button"
              {...control}
              aria-label={name}
              disabled={disabled}
              className={classes(
                'inline-flex size-8.5 shrink-0 cursor-pointer items-center justify-center rounded-md bg-surface text-text',
                fieldBorder(undefined),
                fieldDisabled,
                focusRing,
              )}
            >
              {chosen && <chosen.icon role="img" aria-label={chosen.label} className="size-5" />}
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={popupSpacing.listOffset}
              collisionPadding={popupSpacing.windowPadding}
              // Never taller than the room the window leaves; the grid scrolls inside.
              className="z-50 flex max-h-(--radix-popover-content-available-height) w-110 flex-col rounded-md border border-border bg-surface p-2 shadow-lg"
            >
              <input
                type="text"
                aria-label="Search icons..."
                placeholder="Search icons..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  // The results start at the top, with the chip of their first group marked.
                  pinned.current = false;
                  if (gridRef.current) gridRef.current.scrollTop = 0;
                  setActive(searchGroups(groups, event.target.value)[0]?.name);
                }}
                className={classes(
                  'font-body mb-2 w-full shrink-0 rounded-md px-2 py-1 text-text placeholder:text-text-faint',
                  fieldBorder(undefined),
                  focusRing,
                )}
              />
              <div
                role="toolbar"
                aria-label="Icon groups"
                className="mb-1 flex shrink-0 justify-between border-b border-border pb-1"
              >
                {groups.map((group) => (
                  <Tooltip key={group.name} content={group.name}>
                    <button
                      type="button"
                      aria-label={group.name}
                      aria-current={active === group.name ? true : undefined}
                      disabled={!shown.some((g) => g.name === group.name)}
                      onClick={() => jumpTo(group.name)}
                      className={classes(
                        'inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-secondary',
                        'hover:bg-surface-muted aria-[current=true]:bg-surface-subtle aria-[current=true]:text-text',
                        'disabled:pointer-events-none disabled:opacity-50',
                        focusRing,
                      )}
                    >
                      <group.icon aria-hidden className="size-4.5" />
                    </button>
                  </Tooltip>
                ))}
              </div>
              {shown.length === 0 && <div className="font-body px-1 py-2 text-text-muted select-none">No icons</div>}
              <div
                ref={attachGrid}
                role="group"
                aria-label={label ?? name}
                onScroll={markTop}
                onWheel={unpin}
                onPointerDown={unpin}
                onTouchStart={unpin}
                onKeyDown={unpin}
                className="relative max-h-80 min-h-0 overflow-y-auto"
              >
                {shown.map((group) => (
                  <IconSection key={group.name} group={group} value={value} onPick={pick} />
                ))}
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </FieldFrame>
  );
}

/** A group of the grid: its name, and its icons in rows of 10. */
function IconSection<T extends string>({
  group,
  value,
  onPick,
}: {
  group: IconGroup<T>;
  value: T;
  onPick: (value: T) => void;
}) {
  const headingId = useId();
  return (
    <div role="group" aria-labelledby={headingId} data-group={group.name}>
      <div id={headingId} className="font-caption px-1 pt-2 pb-1 text-text-muted">
        {group.name}
      </div>
      <div className="grid grid-cols-10 gap-1">
        {group.choices.map((choice) => (
          <Tooltip key={choice.value} content={choice.label}>
            <button
              type="button"
              aria-label={choice.label}
              aria-pressed={choice.value === value}
              onClick={() => onPick(choice.value)}
              className={classes(
                'inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-md text-text-secondary',
                'hover:bg-surface-muted aria-pressed:bg-surface-subtle aria-pressed:text-text',
                focusRing,
              )}
            >
              <choice.icon aria-hidden className="size-5" />
            </button>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}
