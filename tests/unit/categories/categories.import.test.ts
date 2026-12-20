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
    expect(service.import([['name', 'color']])).toMatchObject({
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
      ['name', 'mandatory'],
      ['Food', 'yes'],
      ['Transport', 'no'],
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

  it('treats an empty color cell as "not provided": the category gets a color of its own', () => {
    const service = newService();
    const result = service.import([
      ['name', 'color'],
      ['Cat', ''],
    ]);
    expect(result.imported).toBe(1);
    const [row] = service.list({}).items;
    expect(row.color).toMatch(/^#[0-9a-f]{6}$/);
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
    const rowWithoutItsColorCell = ['Food'];
    const result = service.import([['name', 'color'], rowWithoutItsColorCell]);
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
        ['Назва', 'Обовʼязкова'],
        ['Food', 'yes'],
      ],
      { columns: { Назва: 'name', Обовʼязкова: 'mandatory' } },
    );
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(service.list().items.map((c) => [c.name, c.mandatory])).toEqual([['Food', true]]);
  });

  it('import with columns does not read an unlisted header, also one named as a field', () => {
    const service = newService();
    const result = service.import(
      [
        ['Назва', 'mandatory'],
        ['Food', 'yes'],
      ],
      { columns: { Назва: 'name' } },
    );
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(service.list().items.map((c) => [c.name, c.mandatory])).toEqual([['Food', false]]);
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

describe('CategoryService.import — no type', () => {
  it('imports the categories of a file with a Type column and ignores the column', () => {
    const service = newService();
    const result = service.import([
      ['name', 'type'],
      ['Food', 'taxes'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(service.list().items.map((c) => c.name)).toEqual(['Food']);
    expect(service.list().items[0]).not.toHaveProperty('type');
  });
});

describe('CategoryService.import — icon', () => {
  const iconOf = (service: CategoryService, name: string) => service.list({ search: name }).items[0]?.icon;

  it('reads the icon ignoring case and surrounding spaces', () => {
    const service = newService();
    service.import([
      ['name', 'icon'],
      ['Food', ' Shopping-Cart '],
    ]);
    expect(iconOf(service, 'Food')).toBe('shopping-cart');
  });

  it('gives tag to a row with a blank icon or without the icon column', () => {
    const service = newService();
    service.import([
      ['name', 'icon'],
      ['Food', ''],
    ]);
    service.import([['name'], ['Rent']]);
    expect([iconOf(service, 'Food'), iconOf(service, 'Rent')]).toEqual(['tag', 'tag']);
  });

  it('fails a row with an unknown icon and imports the other rows', () => {
    const service = newService();
    const result = service.import([
      ['name', 'icon'],
      ['Food', 'spaceship'],
      ['Rent', 'house'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 1 });
    expect(result.failedRows).toEqual([
      ['name', 'icon', 'Error'],
      ['Food', 'spaceship', 'Invalid icon: spaceship. Expected format: one of the category icons'],
    ]);
    expect(iconOf(service, 'Rent')).toBe('house');
  });
});

describe('CategoryService.import — headers', () => {
  it('reads a header in any case and with spaces around it, and reports failed rows with the header of the file', () => {
    const service = newService();

    const result = service.import([
      ['Name', 'MANDATORY', 'regular ', 'Color', 'Icon'],
      ['Food', 'Yes', 'No', '#6fd2cf', 'pizza'],
      ['Rent', 'Yes', 'Yes', '#a6a6a4', 'spaceship'],
    ]);

    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(service.list({}).items.map((c) => [c.name, c.mandatory, c.regular, c.icon])).toEqual([
      ['Food', true, false, 'pizza'],
    ]);
    expect(result.failedRows[0]).toEqual(['Name', 'MANDATORY', 'regular ', 'Color', 'Icon', 'Error']);
  });
});
