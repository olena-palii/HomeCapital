import { describe, it, expect } from 'vitest';
import { memoryDb, DrizzleRepository, categories } from '@db';
import { CategoryService } from '@services';
import { unwrap } from '../helpers';

function newService() {
  const db = memoryDb();
  return new CategoryService(new DrizzleRepository(db, categories));
}

describe('CategoryService.import — basic counts', () => {
  it('returns all-zero result for empty input', () => {
    const service = newService();
    expect(service.import([])).toMatchObject({ imported: 0, updated: 0, duplicates: 0, failed: 0, failedRows: [] });
  });

  it('returns all-zero result for header-only input', () => {
    const service = newService();
    expect(service.import([['name', 'type']])).toMatchObject({
      imported: 0,
      updated: 0,
      duplicates: 0,
      failed: 0,
      failedRows: [],
    });
  });

  it('imports valid rows and reports correct counts', () => {
    const service = newService();
    const result = service.import([
      ['name', 'type'],
      ['Food', 'expenses'],
      ['Transport', 'taxes'],
    ]);
    expect(result).toMatchObject({ imported: 2, updated: 0, duplicates: 0, failed: 0, failedRows: [] });
    expect(service.list({ search: 'Food' }).items).toHaveLength(1);
    expect(service.list({ search: 'Transport' }).items).toHaveLength(1);
  });

  it('returns empty failedRows when every row is valid', () => {
    const service = newService();
    const result = service.import([['name'], ['Food']]);
    expect(result.failedRows).toEqual([]);
  });
});

describe('CategoryService.import — name validation', () => {
  it('reports "Name is required" when name cell is empty', () => {
    const service = newService();
    const result = service.import([['name'], ['']]);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][1]).toBe('Name is required');
  });

  it('reports max-length error when name exceeds 100 characters', () => {
    const service = newService();
    const result = service.import([['name'], ['a'.repeat(101)]]);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][1]).toBe('Name must be 100 characters or less');
  });

  it('accepts a name of exactly 100 characters', () => {
    const service = newService();
    const result = service.import([['name'], ['a'.repeat(100)]]);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(0);
  });
});

describe('CategoryService.import — boolean fields', () => {
  it.each(['yes', 'YES', 'Yes', 'y', 'Y', 'true', 'TRUE', 'True', '1'])('parses "%s" as mandatory=true', (v) => {
    const service = newService();
    const result = service.import([
      ['name', 'mandatory'],
      ['Cat', v],
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.mandatory).toBe(true);
  });

  it.each(['no', 'NO', 'No', 'n', 'N', 'false', 'FALSE', 'False', '0'])('parses "%s" as mandatory=false', (v) => {
    const service = newService();
    const result = service.import([
      ['name', 'mandatory'],
      ['Cat', v],
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.mandatory).toBe(false);
  });

  it('rejects an invalid boolean value with an "Invalid mandatory" error', () => {
    const service = newService();
    const result = service.import([
      ['name', 'mandatory'],
      ['Cat', 'maybe'],
    ]);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][2]).toContain('Invalid mandatory');
  });

  it('rejects an invalid boolean value in regular column', () => {
    const service = newService();
    const result = service.import([
      ['name', 'regular'],
      ['Cat', 'sometimes'],
    ]);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][2]).toContain('Invalid regular');
  });

  it('treats empty boolean cell as "not provided" (column omitted, default applies)', () => {
    const service = newService();
    const result = service.import([
      ['name', 'mandatory'],
      ['Cat', ''],
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.mandatory).toBe(false);
  });
});

describe('CategoryService.import — type field', () => {
  it.each([
    ['expense', 'expenses'],
    ['expenses', 'expenses'],
    ['tax', 'taxes'],
    ['taxes', 'taxes'],
    ['commission', 'commissions'],
    ['commissions', 'commissions'],
  ])('normalizes "%s" to "%s"', (input, expected) => {
    const service = newService();
    service.import([
      ['name', 'type'],
      ['Cat', input],
    ]);
    const [row] = service.list({}).items;
    expect(row.type).toBe(expected);
  });

  it('is case-insensitive for type aliases', () => {
    const service = newService();
    service.import([
      ['name', 'type'],
      ['Cat', 'EXPENSE'],
    ]);
    const [row] = service.list({}).items;
    expect(row.type).toBe('expenses');
  });

  it.each([
    ['EXPENSES', 'expenses'],
    [' Taxes ', 'taxes'],
    ['Commission', 'commissions'],
  ])('matches "%s" to "%s" in any case and number', (input, expected) => {
    const service = newService();
    service.import([
      ['name', 'type'],
      ['Cat', input],
    ]);
    const [row] = service.list({}).items;
    expect(row.type).toBe(expected);
  });

  it('rejects an unrecognized type with "Invalid type"', () => {
    const service = newService();
    const result = service.import([
      ['name', 'type'],
      ['Cat', 'salary'],
    ]);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][2]).toContain('Invalid type');
  });

  it('treats empty type cell as "not provided" (column omitted, default applies)', () => {
    const service = newService();
    const result = service.import([
      ['name', 'type'],
      ['Cat', ''],
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.type).toBe('expenses');
  });
});

describe('CategoryService.import — color field', () => {
  it('accepts a valid 6-digit hex color', () => {
    const service = newService();
    const result = service.import([
      ['name', 'color'],
      ['Cat', '#ff0000'],
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.color).toBe('#ff0000');
  });

  it('rejects a named color with "Invalid color"', () => {
    const service = newService();
    const result = service.import([
      ['name', 'color'],
      ['Cat', 'red'],
    ]);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][2]).toContain('Invalid color');
  });

  it('rejects a 3-digit hex color', () => {
    const service = newService();
    const result = service.import([
      ['name', 'color'],
      ['Cat', '#fff'],
    ]);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][2]).toContain('Invalid color');
  });

  it('treats empty color cell as "not provided" (column omitted, default applies)', () => {
    const service = newService();
    const result = service.import([
      ['name', 'color'],
      ['Cat', ''],
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.color).toBe('#2563eb');
  });
});

describe('CategoryService.import — duplicates', () => {
  it('counts within-batch duplicate names as duplicates and inserts one of them', () => {
    const service = newService();
    const result = service.import([['name'], ['Food'], ['Food'], ['Food']]);
    expect(result.imported).toBe(1);
    expect(result.duplicates).toBe(2);
    expect(result.failed).toBe(0);
  });

  it('counts names differing only in case or number as duplicates within the file', () => {
    const service = newService();
    const result = service.import([['name'], ['Gifts'], ['gift'], ['GIFTS']]);
    expect(result.imported).toBe(1);
    expect(result.duplicates).toBe(2);
    expect(service.list({}).items.map((c) => c.name)).toEqual(['Gifts']);
  });

  it('reports a blank name as required next to a stored category without throwing', () => {
    const service = newService();
    service.create({ name: 'Gifts' });
    const result = service.import([['name'], ['   '], ['Кава']]);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.failedRows[1][1]).toBe('Name is required');
  });

  it('counts "gift" as a duplicate of a stored "Gifts"', () => {
    const service = newService();
    service.create({ name: 'Gifts' });
    const result = service.import([['name'], ['gift']]);
    expect(result.imported).toBe(0);
    expect(result.duplicates).toBe(1);
  });

  it('counts a name already in DB as a duplicate', () => {
    const service = newService();
    unwrap(service.create({ name: 'Existing' }));
    const result = service.import([['name'], ['Existing']]);
    expect(result.imported).toBe(0);
    expect(result.duplicates).toBe(1);
  });

  it('returns a name already stored in duplicateRows as in the file, with the header', () => {
    const service = newService();
    unwrap(service.create({ name: 'Gifts' }));
    const result = service.import([
      ['name', 'color'],
      ['Food', '#ff0000'],
      [' gift ', '#00ff00'],
    ]);
    expect(result.duplicateRows).toEqual([
      ['name', 'color'],
      [' gift ', '#00ff00'],
    ]);
  });

  it('returns the later copies of a name repeated within the file in duplicateRows', () => {
    const service = newService();
    const result = service.import([['name'], ['Gifts'], ['Rent'], ['gift'], ['GIFTS']]);
    expect(result.duplicateRows).toEqual([['name'], ['gift'], ['GIFTS']]);
  });

  it('returns an empty duplicateRows when nothing is a duplicate', () => {
    const service = newService();
    const result = service.import([['name'], ['Gifts'], ['Rent']]);
    expect(result.duplicateRows).toEqual([]);
  });

  it('inserts nothing when every row matches an existing DB name', () => {
    const service = newService();
    unwrap(service.create({ name: 'Food' }));
    unwrap(service.create({ name: 'Rent' }));
    const result = service.import([['name'], ['Food'], ['Rent']]);
    expect(result.imported).toBe(0);
    expect(result.duplicates).toBe(2);
    expect(result.failed).toBe(0);
  });
});

describe('CategoryService.import — error CSV', () => {
  it('returns header row with "Error" appended when there are failures', () => {
    const service = newService();
    const result = service.import([
      ['name', 'color'],
      ['', 'red'],
    ]);
    expect(result.failedRows[0]).toEqual(['name', 'color', 'Error']);
  });

  it('preserves original raw cell values (pre-trim) in error rows', () => {
    const service = newService();
    const result = service.import([
      ['name', 'mandatory'],
      ['  Cat  ', '  oops  '],
    ]);
    expect(result.failedRows[1][0]).toBe('  Cat  ');
    expect(result.failedRows[1][1]).toBe('  oops  ');
    expect(result.failedRows[1][2]).toContain('Invalid mandatory');
  });
});

describe('CategoryService.import — column handling', () => {
  it('ignores unknown header columns', () => {
    const service = newService();
    const result = service.import([
      ['name', 'external_id', 'notes'],
      ['Food', '123', 'some note'],
    ]);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(0);
    expect(service.list({ search: 'Food' }).items).toHaveLength(1);
  });

  it('pads short rows with empty strings for missing trailing cells', () => {
    const service = newService();
    const result = service.import([
      ['name', 'type'],
      ['Food'], // type cell missing
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.name).toBe('Food');
  });
});

describe('CategoryService.import — mixed batch', () => {
  it('imports valid rows, counts duplicates, and reports parse errors in one pass', () => {
    const service = newService();
    unwrap(service.create({ name: 'Existing' }));
    const result = service.import([
      ['name', 'mandatory'],
      ['NewCat', ''],
      ['Existing', ''],
      ['', ''],
    ]);
    expect(result.imported).toBe(1);
    expect(result.duplicates).toBe(1);
    expect(result.failed).toBe(1);
    expect(service.list({ search: 'NewCat' }).items).toHaveLength(1);
  });
});

describe('CategoryService.import — columns option', () => {
  it('import with columns maps file headers to fields', () => {
    const service = newService();
    const result = service.import(
      [
        ['Назва', 'Тип'],
        ['Food', 'tax'],
      ],
      { columns: { Назва: 'name', Тип: 'type' } },
    );
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(service.list().items.map((c) => [c.name, c.type])).toEqual([['Food', 'taxes']]);
  });

  it('import with columns maps unlisted headers to fields of the same name', () => {
    const service = newService();
    const result = service.import(
      [
        ['Назва', 'type'],
        ['Food', 'tax'],
      ],
      { columns: { Назва: 'name' } },
    );
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(service.list().items.map((c) => [c.name, c.type])).toEqual([['Food', 'taxes']]);
  });

  it("import with columns reports failed rows with the file's original header and cells", () => {
    const service = newService();
    const result = service.import(
      [
        ['Назва', 'Колір', 'Нотатки'],
        ['Food', 'red', 'for groceries'],
      ],
      { columns: { Назва: 'name', Колір: 'color' } },
    );
    expect(result).toMatchObject({ imported: 0, failed: 1 });
    expect(result.failedRows).toEqual([
      ['Назва', 'Колір', 'Нотатки', 'Error'],
      ['Food', 'red', 'for groceries', expect.stringContaining('Invalid color')],
    ]);
  });
});
