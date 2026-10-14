import { describe, it, expect } from 'vitest';
import { newRateService } from './helpers';

describe('RateService.describe', () => {
  it('returns empty batchFields, the import fields, and the export columns', () => {
    expect(newRateService().describe()).toEqual({
      batchFields: [],
      importFields: { required: ['date', 'from_currency', 'to_currency', 'rate'], optional: [] },
      exportColumns: ['id', 'created_at', 'updated_at', 'origin', 'date', 'from_currency', 'to_currency', 'rate'],
    });
  });
});
