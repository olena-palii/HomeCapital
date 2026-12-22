import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { IconButton, Select, Switch, ToggleGroup } from '../components/base';
import { SettingsDialog } from '../components/settings';
import { useGalleryBanks } from './pages/gallery-banks';
import type {
  BackupsProps,
  BackupsState,
  ClaudeAccess,
  ClaudeMcpProps,
  UpdatesProps,
  UpdatesState,
  UpdatesStatus,
} from '../components/settings';
import { classes, focusRingInside } from '../styles/classes';
import { chartPaletteOptions, darkThemes, lightThemes, shownCharts, shownKind } from '../styles/theme';
import type { DarkTheme, LightTheme, ThemeSwatch } from '../styles/theme';
import { useAppearance } from '../styles/useAppearance';
import { defaultGalleryPage, findGalleryPage, galleryGroups } from './registry';

type PreviewWidth = 'full' | '720' | '480';

const themeOptions: { value: LightTheme | DarkTheme; label: string; swatch: ThemeSwatch }[] = [
  ...lightThemes,
  ...darkThemes,
];

const widthOptions: { value: PreviewWidth; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: '720', label: '720px' },
  { value: '480', label: '480px' },
];

const canvasClasses: Record<PreviewWidth, string> = {
  full: 'w-full',
  '720': 'w-[720px] max-w-full rounded-lg border border-dashed border-border-strong p-6',
  '480': 'w-[480px] max-w-full rounded-lg border border-dashed border-border-strong p-6',
};

function pageFromHash(): string {
  const slug = window.location.hash.replace(/^#/, '');
  return findGalleryPage(slug)?.id ?? defaultGalleryPage.id;
}

export type GalleryProps = {
  initialPage?: string;
};

export function Gallery({ initialPage }: GalleryProps = {}) {
  const [pageId, setPageId] = useState<string>(() =>
    initialPage ? (findGalleryPage(initialPage)?.id ?? defaultGalleryPage.id) : pageFromHash(),
  );
  const [width, setWidth] = useState<PreviewWidth>('full');
  const mainRef = useRef<HTMLElement>(null);
  const { appearance, setAppearance } = useAppearance();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const backups = useGalleryBackups();
  const claude = useGalleryClaude();
  const banks = useGalleryBanks();
  const updates = useGalleryUpdates();
  const setTheme = (theme: LightTheme | DarkTheme) => {
    const light = lightThemes.find((option) => option.value === theme)?.value;
    const dark = darkThemes.find((option) => option.value === theme)?.value;
    if (light) setAppearance({ ...appearance, mode: 'light', light });
    else if (dark) setAppearance({ ...appearance, mode: 'dark', dark });
  };

  useEffect(() => {
    const onHashChange = () => setPageId(pageFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [pageId]);

  const open = (id: string) => {
    setPageId(id);
    window.history.replaceState(null, '', `#${id}`);
  };

  const current = findGalleryPage(pageId) ?? defaultGalleryPage;
  const Page = current.component;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-6">
        <span className="font-heading text-heading">Home Capital: component gallery</span>
        <div className="flex items-center gap-3">
          <div role="group" aria-label="Preview width" className="flex items-center gap-2">
            <span className="font-caption text-text-muted">Width</span>
            <ToggleGroup type="single" value={width} onChange={setWidth} options={widthOptions} />
          </div>
          <Select
            aria-label="Theme"
            value={appearance[shownKind(appearance)]}
            onChange={setTheme}
            options={themeOptions}
          />
          <Select
            aria-label="Chart colors"
            value={shownCharts(appearance)}
            onChange={(charts) =>
              setAppearance({
                ...appearance,
                [shownKind(appearance) === 'dark' ? 'darkCharts' : 'lightCharts']: charts,
              })
            }
            options={chartPaletteOptions(shownKind(appearance))}
          />
          <Switch label="Demo open" checked={backups.paused ?? false} onChange={backups.onPausedChange} />
          <Select
            aria-label="Update status"
            value={updates.shown}
            onChange={updates.onShownChange}
            options={updateStatusOptions}
          />
          <IconButton icon={Settings} label="Settings" onClick={() => setSettingsOpen(true)} />
        </div>
        {settingsOpen && (
          <SettingsDialog
            appearance={appearance}
            onAppearanceChange={setAppearance}
            backups={backups}
            banks={banks}
            claude={claude}
            updates={updates}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </header>
      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Components"
          className="flex w-56 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface-muted py-4"
        >
          {galleryGroups.map((group) => {
            const headingId = `gallery-group-${group.title.toLowerCase()}`;
            return (
              <section key={group.title} aria-labelledby={headingId}>
                <h2 id={headingId} className="font-overline px-4 pb-2 text-text-muted">
                  {group.title}
                </h2>
                <ul>
                  {group.items.map(({ id, label }) => {
                    const active = id === current.id;
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => open(id)}
                          className={classes(
                            'font-body flex w-full cursor-pointer items-center px-4 py-1.5 text-left',
                            active ? 'bg-primary text-on-primary' : 'text-text hover:bg-border',
                            focusRingInside,
                          )}
                        >
                          {label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </nav>
        <main ref={mainRef} className="min-w-0 flex-1 overflow-y-auto bg-surface p-6 [scrollbar-gutter:stable]">
          <div className="flex flex-col gap-6">
            <h1 className="font-title text-text">{current.label}</h1>
            <div data-testid="gallery-canvas" className={classes('@container', canvasClasses[width])}>
              <Page />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

const galleryBackups: BackupsState = {
  enabled: true,
  folder: '/Users/me/Documents/Home Capital Backups',
  frequency: 'daily',
  keep: 3,
  last_backup: '2026-12-16T09:12:00',
  last_attempt: {
    at: '2026-12-16T10:12:00',
    ok: false,
    message: 'folder not found',
  },
};

const GALLERY_CLAUDE_CONFIG = JSON.stringify(
  {
    mcpServers: {
      'Home Capital': {
        command: '/Applications/Home Capital.app/Contents/MacOS/Home Capital',
        args: [
          '/Applications/Home Capital.app/Contents/Resources/app.asar.unpacked/dist-electron/mcp-proxy.mjs',
          '--socket',
          '/Users/me/Library/Application Support/home-capital/mcp.sock',
        ],
        env: { ELECTRON_RUN_AS_NODE: '1' },
      },
    },
  },
  null,
  2,
);

function useGalleryClaude(): ClaudeMcpProps {
  const [access, setAccess] = useState<ClaudeAccess>({
    rules: 'write',
    formats: 'write',
    records: 'read',
    tables: 'read',
    reports: 'read',
  });
  return {
    state: {
      access,
      config: GALLERY_CLAUDE_CONFIG,
      config_file: '/Users/me/Library/Application Support/Claude/claude_desktop_config.json',
    },
    refusal: null,
    onChange: (patch) => setAccess((shown) => ({ ...shown, ...patch })),
    onCopy: () => Promise.resolve(true),
  };
}

type GalleryUpdate = UpdatesStatus | 'ready-installer';

const updateStatusOptions: { value: GalleryUpdate; label: string }[] = (
  ['idle', 'checking', 'latest', 'downloading', 'ready', 'ready-installer', 'failed', 'not-packaged'] as const
).map((shown) => ({ value: shown, label: `Update: ${shown}` }));

const galleryUpdate = (shown: GalleryUpdate): Partial<UpdatesState> => {
  if (shown === 'downloading') return { status: shown, available: '1.2.0', percent: 45 };
  if (shown === 'ready') return { status: shown, available: '1.2.0' };
  if (shown === 'ready-installer') return { status: 'ready', available: '1.2.0', installs: 'installer' };
  if (shown === 'failed') return { status: shown, failure: 'offline' };
  return { status: shown };
};

function useGalleryUpdates(): UpdatesProps & { shown: GalleryUpdate; onShownChange: (shown: GalleryUpdate) => void } {
  const empty: UpdatesState = {
    version: '1.1.0',
    automatic: true,
    status: 'idle',
    available: null,
    percent: null,
    failure: null,
    installs: 'restart',
  };
  const [shown, setShown] = useState<GalleryUpdate>('idle');
  const [state, setState] = useState<UpdatesState>(empty);
  const show = (next: GalleryUpdate) => {
    setShown(next);
    setState({ ...empty, automatic: state.automatic, ...galleryUpdate(next) });
  };
  return {
    state,
    shown,
    onShownChange: show,
    onCheck: () => show('checking'),
    onInstall: () => show('latest'),
    onReleaseNotes: () => {},
    onAutomaticChange: (automatic) => setState({ ...state, automatic }),
  };
}

function useGalleryBackups(): BackupsProps & { onPausedChange: (paused: boolean) => void } {
  const [state, setState] = useState(galleryBackups);
  const [paused, setPaused] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const succeeded = () => {
    const at = new Date().toISOString();
    return { last_backup: at, last_attempt: { at, ok: true, message: null } };
  };
  return {
    state,
    refusal,
    paused,
    onPausedChange: setPaused,
    onChange: (patch) => {
      if (patch.enabled && state.folder === null) return setRefusal('Choose a folder first');
      if (patch.keep !== undefined && !(Number.isInteger(patch.keep) && patch.keep >= 1 && patch.keep <= 100))
        return setRefusal('Keep must be a whole number from 1 to 100');
      setRefusal(null);
      setState({ ...state, ...patch, ...(patch.enabled && !state.enabled ? succeeded() : {}) });
    },
    onChooseFolder: () => {
      setRefusal(null);
      setState({ ...state, folder: '/Volumes/Backup Disk/Home Capital' });
    },
    onRunNow: () => {
      setRefusal(null);
      const made = { ...state, ...succeeded() };
      setState(made);
      return Promise.resolve(made.last_attempt);
    },
  };
}
