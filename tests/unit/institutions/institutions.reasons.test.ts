import { describe, it, expect } from 'vitest';
import { INSTITUTION_LABEL } from '@services/institutions';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('InstitutionService reasons', () => {
  it('a label keeps its match key once an import adds the institution it names: rows of one file before and after the add stay the same', () => {
    const { institutions } = newServices();
    const before = institutions.matchKey(INSTITUTION_LABEL, 'New Bank');

    unwrap(institutions.createImported({ [INSTITUTION_LABEL]: 'New Bank' }));

    expect(institutions.matchKey(INSTITUTION_LABEL, 'new bank')).toBe(before);
  });

  it('a code and the name of one broker have one match key: a label names an institution by either', () => {
    const { institutions } = newServices();
    unwrap(institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));

    expect(institutions.matchKey(INSTITUTION_LABEL, 'ibkr')).toBe(
      institutions.matchKey(INSTITUTION_LABEL, 'Interactive Brokers'),
    );
  });
});
