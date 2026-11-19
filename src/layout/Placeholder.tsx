export type PlaceholderProps = {
  /** Title of the page that is not built yet. */
  title: string;
};

/** Shown instead of a page that is not built yet (user-interface.md 3.1). */
export function Placeholder({ title }: PlaceholderProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <h1 className="font-title text-text">{title}</h1>
      <p className="font-body text-text-muted">This view is not yet implemented</p>
    </div>
  );
}
