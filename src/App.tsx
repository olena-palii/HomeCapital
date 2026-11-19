import { useState } from 'react';
import { MessageBox, Spinner, useLoadingIndicator } from './components/base';
import { Header } from './layout/Header';
import { Placeholder } from './layout/Placeholder';
import { Sidebar } from './layout/Sidebar';
import { WorkingArea } from './layout/WorkingArea';
import { findMenuItem, startPage, tabOf } from './layout/menu';
import { useSelection } from './layout/useSelection';
import type { MenuTab, PageId } from './layout/menu';

/** The application window of user-interface.md 3.1. */
function App() {
  const [page, setPage] = useState<PageId>(startPage);
  const [tab, setTab] = useState<MenuTab>('data');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const selection = useSelection(page);
  const loading = useLoadingIndicator(!selection.ready && !selection.error);

  /** Opens a page and shows its tab, so its menu item is visible even when it was opened from outside the menu. */
  const open = (next: PageId) => {
    setPage(next);
    setTab(tabOf(next));
  };

  return (
    <div className="flex h-screen flex-col">
      <Header
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        selection={selection}
        onOpenCurrencies={() => open('data/currencies')}
      />
      <div className="flex min-h-0 flex-1">
        {sidebarOpen && <Sidebar tab={tab} onTabChange={setTab} page={page} onOpen={open} />}
        <WorkingArea page={page}>
          {/* A spinner once shown stays its minimum time, even when the data is ready by then. */}
          {selection.error ? (
            <MessageBox kind="error" title="Could not load the app data">
              {selection.error}
            </MessageBox>
          ) : loading ? (
            <div className="flex h-full items-center justify-center">
              <Spinner />
            </div>
          ) : (
            selection.ready && <Placeholder title={findMenuItem(page).title} />
          )}
        </WorkingArea>
      </div>
    </div>
  );
}

export default App;
