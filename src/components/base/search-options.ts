/**
 * The options a search of a dropdown list shows.
 * @param options - every option of the list.
 * @param search - what the user typed.
 * @returns the options whose label or description contains the search, ignoring case, in their order; an option
 * whose label is the search comes first.
 */
export function searchOptions<O extends { label: string; description?: string }>(
  options: readonly O[],
  search: string,
): O[] {
  const text = search.trim().toLowerCase();
  const shown = options.filter((option) =>
    [option.label, option.description ?? ''].some((part) => part.toLowerCase().includes(text)),
  );
  const exact = (option: O) => option.label.toLowerCase() === text;
  return [...shown.filter(exact), ...shown.filter((option) => !exact(option))];
}
