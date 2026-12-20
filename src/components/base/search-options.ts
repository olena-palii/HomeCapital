export function searchOptions<O extends { label: string; description?: string; keywords?: string }>(
  options: readonly O[],
  search: string,
): O[] {
  const text = search.trim().toLowerCase();
  const shown = options.filter((option) =>
    [option.label, option.description ?? '', option.keywords ?? ''].some((part) => part.toLowerCase().includes(text)),
  );
  const exact = (option: O) => option.label.toLowerCase() === text;
  return [...shown.filter(exact), ...shown.filter((option) => !exact(option))];
}
