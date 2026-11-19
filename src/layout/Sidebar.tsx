import { ChartColumn, Database } from 'lucide-react';
import { Tabs } from '../components/base';
import { classes, focusRingInside } from '../styles/classes';
import { menu } from './menu';
import type { MenuTab, PageId } from './menu';

export type SidebarProps = {
  /** The tab whose menu is shown. */
  tab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  /** The open page; its item is highlighted. */
  page: PageId;
  onOpen: (page: PageId) => void;
};

const tabs = [
  { value: 'data' as const, label: 'Data', icon: Database },
  { value: 'reports' as const, label: 'Reports', icon: ChartColumn },
];

/** The sidebar of user-interface.md 3.3: Data and Reports tabs over their menus. */
export function Sidebar({ tab, onTabChange, page, onOpen }: SidebarProps) {
  return (
    <nav aria-label="Menu" className="flex w-56 shrink-0 flex-col border-r border-border bg-surface-muted">
      <Tabs label="Menu tabs" value={tab} onChange={onTabChange} tabs={tabs} className="min-h-0 flex-1">
        {/* Only the menu scrolls, under the tabs, so the tabs never move. */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-4">
          {menu[tab].map((section) => {
            const headingId = `menu-${tab}-${section.title.toLowerCase()}`;
            return (
              <section key={section.title} aria-labelledby={headingId}>
                <h2 id={headingId} className="font-overline px-4 pb-2 text-text-muted">
                  {section.title}
                </h2>
                <ul>
                  {section.items.map(({ id, label, icon: Icon }) => {
                    const current = id === page;
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          aria-current={current ? 'page' : undefined}
                          onClick={() => onOpen(id)}
                          className={classes(
                            'font-body flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left',
                            current ? 'bg-primary text-on-primary' : 'text-text hover:bg-border',
                            focusRingInside,
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                          {label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </Tabs>
    </nav>
  );
}
