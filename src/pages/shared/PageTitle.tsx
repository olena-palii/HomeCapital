import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';

export type PageBack = {
  label: string;
  onBack: () => void;
};

export type PageTitleProps = {
  title: string;
  actions?: ReactNode;
  back?: PageBack;
};

const HEIGHT_OF_PAGE_HEADER_BUTTONS = 'min-h-9.5';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

export function PageTitle({ title, actions, back }: PageTitleProps) {
  const onBack = back?.onBack;

  useEffect(() => {
    if (!onBack) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (isEditableTarget(event.target)) return;
      const isAltLeft =
        event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.key === 'ArrowLeft';
      const isCmdBracket = event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey && event.key === '[';
      const isBrowserBack = event.key === 'BrowserBack';
      if (isAltLeft || isCmdBracket || isBrowserBack) {
        event.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  return (
    <div className="flex flex-col gap-2">
      {back && (
        <div>
          <button
            type="button"
            onClick={back.onBack}
            className={classes(
              'font-label inline-flex min-w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-surface-subtle px-2.5 py-1 whitespace-nowrap text-text hover:bg-border',
              focusRing,
            )}
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden />
            <span>{back.label}</span>
          </button>
        </div>
      )}
      <div
        className={classes(
          HEIGHT_OF_PAGE_HEADER_BUTTONS,
          'flex flex-wrap items-center justify-between gap-x-4 gap-y-2',
        )}
      >
        <h1 className="font-title whitespace-nowrap text-text">{title}</h1>
        {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
