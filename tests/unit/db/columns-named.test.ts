import { describe, it, expect } from 'vitest';
import { columnsNamed } from '@db';

describe('columnsNamed', () => {
  it('names the columns of every condition, sort, and grouping, not their values', () => {
    expect(
      columnsNamed({
        filter: { currency: '"proposal_x' },
        ranges: [{ column: 'date', gte: '2025-01-01' }],
        oneOf: [{ column: 'status', values: ['pending'] }],
        notNull: ['amount'],
        anyOf: [[{ filter: { kind: 1 } }, { ranges: [{ column: 'sent_date', gte: '2025-01-01' }] }]],
        search: { columns: ['description'], term: 'proposal_action', orOneOf: [{ column: 'label', values: [] }] },
        sort: [{ column: 'proposal_level', order: 'asc' }],
        column: 'original_amount',
        groupBy: ['category_id'],
        yearOf: 'date',
      }).sort(),
    ).toEqual(
      [
        'amount',
        'category_id',
        'currency',
        'date',
        'date',
        'description',
        'kind',
        'label',
        'original_amount',
        'proposal_level',
        'sent_date',
        'status',
      ].sort(),
    );
  });

  it('reads the filter of a selection, and nothing of a list of ids', () => {
    expect(columnsNamed({ selection: { filter: { proposal_action: 'create' } }, sort: [] })).toEqual([
      'proposal_action',
    ]);
    expect(columnsNamed({ selection: [1, 2], sort: [] })).toEqual([]);
  });
});
