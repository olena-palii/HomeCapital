import { describe, it, expect } from 'vitest';
import { EnumField } from '@services/core/fields';
import { DEFAULT_FORMATS } from '@services/core/formats';

describe('EnumField', () => {
  it('an enum value is exported with a capital first letter', () => {
    const field = new EnumField('type', ['transfer', 'fx', 'atm']);
    expect(['transfer', 'fx', 'atm'].map((v) => field.exportFormat(v))).toEqual(['Transfer', 'Fx', 'Atm']);
  });

  it('a verbatim enum value is exported as stored', () => {
    const field = new EnumField('icon', ['shopping-cart', 'car']).verbatim();
    expect(field.exportFormat('shopping-cart')).toBe('shopping-cart');
  });

  it('an exported value is imported back in any case', () => {
    const field = new EnumField('type', ['transfer', 'fx', 'atm']);
    const read = (cell: string) => field.schemaImport(DEFAULT_FORMATS).parse(cell);
    expect([read(field.exportFormat('fx')), read('ATM'), read('transfer')]).toEqual(['fx', 'atm', 'transfer']);
  });
});
