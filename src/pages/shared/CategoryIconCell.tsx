import { categoryIcon } from './category-icons';

/**
 * The icon of a category in a table cell, as the Icon field shows it: `text-secondary`, named by its name.
 * @param icon - the icon as the backend gives it.
 */
export function CategoryIconCell({ icon }: { icon: string }) {
  const choice = categoryIcon(icon);
  if (!choice) return null;
  return <choice.icon role="img" aria-label={choice.label} className="size-5 text-text-secondary" />;
}
