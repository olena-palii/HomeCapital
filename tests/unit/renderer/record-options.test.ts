import { describe, expect, it } from 'vitest';
import { catalogOptions, enumOptions } from '../../../src/pages/shared/options';

const countries = [
  { code: 'UA', name: 'Ukraine' },
  { code: 'AT', name: 'Austria' },
  { code: 'DE', name: 'Germany' },
  { code: 'CZ', name: 'Czechia' },
];

describe('catalogOptions', () => {
  it('lists the used codes first, then the others, each A→Z by code, each with its name as description and after its code when chosen', () => {
    expect(catalogOptions(countries, ['UA', 'CZ'])).toEqual([
      { value: 'CZ', label: 'CZ', description: 'Czechia', chosenLabel: 'CZ Czechia' },
      { value: 'UA', label: 'UA', description: 'Ukraine', chosenLabel: 'UA Ukraine' },
      { value: 'AT', label: 'AT', description: 'Austria', chosenLabel: 'AT Austria' },
      { value: 'DE', label: 'DE', description: 'Germany', chosenLabel: 'DE Germany' },
    ]);
  });

  it('with no used codes lists every code A→Z', () => {
    expect(catalogOptions(countries, []).map((o) => o.value)).toEqual(['AT', 'CZ', 'DE', 'UA']);
  });
});

describe('enumOptions', () => {
  it('lists the values in their order with their labels', () => {
    expect(enumOptions({ atm: 'ATM', investment: 'Investment', other: 'Other' })).toEqual([
      { value: 'atm', label: 'ATM' },
      { value: 'investment', label: 'Investment' },
      { value: 'other', label: 'Other' },
    ]);
  });
});
