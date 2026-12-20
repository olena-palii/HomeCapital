import { categoryIcon } from './category-icons';

export function CategoryIconCell({ icon }: { icon: string }) {
  const choice = categoryIcon(icon);
  if (!choice) return null;
  return <choice.icon role="img" aria-label={choice.label} className="size-5 text-text-secondary" />;
}
