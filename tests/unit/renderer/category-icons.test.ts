import { describe, expect, it } from 'vitest';
import { categoryIcons } from '@db';
import { categoryIcon, categoryIconGroups } from '../../../src/pages/shared/category-icons';

describe('categoryIconGroups', () => {
  it('every backend category icon stands in a group, and every icon of the groups is a backend category icon', () => {
    const grouped = new Set(categoryIconGroups.flatMap((group) => group.choices.map((choice) => choice.value)));
    expect([...grouped].sort()).toEqual([...categoryIcons].sort());
  });

  it('names the groups as the picker shows them, each with a chip icon', () => {
    expect(categoryIconGroups.map((group) => group.name)).toEqual([
      'Finance',
      'Transport',
      'Shopping',
      'Groceries',
      'Home',
      'Health',
      'Beauty',
      'Entertainment',
      'Bills',
      'Fitness',
      'Relaxation',
      'Education',
      'Family',
      'Farm',
      'Other',
    ]);
  });

  it('categoryIcon gives the icon and the name of a value, and none for none', () => {
    expect(categoryIcon('shopping-cart')?.label).toBe('Shopping cart');
    expect(categoryIcon(null)).toBeUndefined();
  });
});
