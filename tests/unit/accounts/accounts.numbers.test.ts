import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';

describe('AccountService: numbers', () => {
  it('an account keeps its account number and IBAN as typed, and one created without them has none', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const main = addAccount(services, {
      institution_id: fio.id,
      name: 'Main',
      account_number: ' 4711223344/2010 ',
      iban: 'CZ65 0800 0000 1920 0014 5399',
    });
    expect(main).toMatchObject({ account_number: '4711223344/2010', iban: 'CZ65 0800 0000 1920 0014 5399' });
    expect(services.accounts.get(main.id)).toMatchObject({
      account_number: '4711223344/2010',
      iban: 'CZ65 0800 0000 1920 0014 5399',
    });
    const plain = addAccount(services, { institution_id: fio.id, name: 'Savings' });
    expect(plain).toMatchObject({ account_number: null, iban: null });
    expect(plain).not.toHaveProperty('type');
    expect(plain).not.toHaveProperty('last_four');
    expect(unwrap(services.accounts.update(plain.id, {})).account_number).toBeNull();
  });

  it('an update sets a number, and an empty value clears it', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const main = addAccount(services, { institution_id: fio.id, name: 'Main' });
    expect(unwrap(services.accounts.update(main.id, { account_number: '4711223344/2010' })).account_number).toBe(
      '4711223344/2010',
    );
    expect(unwrap(services.accounts.update(main.id, { iban: 'CZ6508000000192000145399' })).iban).toBe(
      'CZ6508000000192000145399',
    );
    expect(unwrap(services.accounts.update(main.id, { account_number: '' }))).toMatchObject({
      account_number: null,
      iban: 'CZ6508000000192000145399',
    });
    expect(unwrap(services.accounts.update(main.id, { iban: null })).iban).toBeNull();
  });

  it('an IBAN that is not 2 letters, 2 digits, and 11 to 30 letters or digits is refused on iban', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const refused = {
      ok: false,
      issues: [{ field: 'iban', message: 'IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits' }],
    };
    for (const iban of ['1234567890123456', 'CZ6X08000000192000145399', 'CZ65 0800 0000', 'CZ65-0800-0000-1920-0014'])
      expect(services.accounts.create({ institution_id: fio.id, name: 'Main', iban })).toEqual(refused);
    expect(services.accounts.create({ institution_id: fio.id, name: 'Main', iban: `CZ65${'1'.repeat(31)}` })).toEqual(
      refused,
    );
    const main = addAccount(services, { institution_id: fio.id, name: 'Main', iban: 'cz65 0800 0000 1920 0014 5399' });
    expect(main.iban).toBe('cz65 0800 0000 1920 0014 5399');
    expect(addAccount(services, { institution_id: fio.id, name: 'Short', iban: `NO93${'8'.repeat(11)}` }).iban).toBe(
      'NO9388888888888',
    );
    expect(services.accounts.update(main.id, { iban: 'nonsense' })).toEqual(refused);
  });

  it('an account number another account of the institution has is refused on account_number, ignoring case, spaces, and the part after "/"', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '4711223344/2010' });
    const savings = addAccount(services, { institution_id: fio.id, name: 'Savings' });
    const used = (value: string) => ({
      ok: false,
      issues: [{ field: 'account_number', message: `Account number "${value}" is used by account "Main"` }],
    });
    expect(services.accounts.update(savings.id, { account_number: '4711 2233 44/0800' })).toEqual(
      used('4711 2233 44/0800'),
    );
    expect(services.accounts.create({ institution_id: fio.id, name: 'Other', account_number: '4711223344' })).toEqual(
      used('4711223344'),
    );
    expect(services.accounts.get(savings.id)?.account_number).toBeNull();
    expect(unwrap(services.accounts.update(savings.id, { account_number: '4711223345/2010' })).account_number).toBe(
      '4711223345/2010',
    );
    // An account keeps its own number.
    const main = services.accounts.list({ search: 'Main' }).items[0];
    expect(unwrap(services.accounts.update(main.id, { account_number: '4711223344/0800' })).account_number).toBe(
      '4711223344/0800',
    );
  });

  it('an IBAN another account of the institution has is refused on iban', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'UAH', iban: 'UA44 1234 5600 0000 0012 3456 0005' });
    const used = (value: string) => ({
      ok: false,
      issues: [{ field: 'iban', message: `IBAN "${value}" is used by account "UAH"` }],
    });
    expect(
      services.accounts.create({ institution_id: mono.id, name: 'Other', iban: 'ua441234560000000012345600 05' }),
    ).toEqual(used('ua441234560000000012345600 05'));
    // An account number and an IBAN are not compared with each other.
    expect(
      addAccount(services, { institution_id: mono.id, name: 'Other', account_number: 'UA441234560000000012345600 05' })
        .account_number,
    ).toBe('UA441234560000000012345600 05');
  });

  it('an import refuses a number a stored account of the institution has, or an earlier row of the file, and skips the same account as a duplicate', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '4711223344/2010' });
    const result = services.accounts.import([
      ['institution', 'name', 'account_number', 'iban'],
      ['Fio', 'Other', '4711 2233 44', ''],
      ['Fio', 'main', '4711223344/2010', ''],
      ['Fio', 'Savings', '', 'CZ6508000000192000145399'],
      ['Fio', 'Spare', '', 'cz65 0800 0000 1920 0014 5399'],
      ['Fio', 'savings', '', 'CZ6508000000192000145399'],
    ]);
    expect([result.imported, result.duplicates, result.failed]).toEqual([1, 2, 2]);
    expect(result.failedRows.slice(1).map((cells) => cells[cells.length - 1])).toEqual([
      'Account number "4711 2233 44" is used by account "Main"',
      'IBAN "cz65 0800 0000 1920 0014 5399" is used by account "Savings"',
    ]);
  });

  it('an import refuses the IBAN of a stored account of the same name with another shown number', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    addAccount(services, {
      institution_id: fio.id,
      name: 'Main',
      account_number: '1111223344',
      iban: 'CZ6508000000192000145399',
    });
    const result = services.accounts.import([
      ['institution', 'name', 'account_number', 'iban'],
      ['Fio', 'Main', '', 'CZ65 0800 0000 1920 0014 5399'],
      ['Fio', 'main', '1111223344', 'CZ6508000000192000145399'],
    ]);
    expect([result.imported, result.duplicates, result.failed]).toEqual([0, 1, 1]);
    expect(result.failedRows.slice(1).map((cells) => cells[cells.length - 1])).toEqual([
      'IBAN "CZ65 0800 0000 1920 0014 5399" is used by account "Main"',
    ]);
  });

  it('a batch update refuses to move accounts into an institution where another account has their number', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const north = addBank(services, 'Northbank');
    addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '4711223344/2010' });
    const other = addAccount(services, { institution_id: north.id, name: 'Other', account_number: '4711223344' });
    const spare = addAccount(services, { institution_id: north.id, name: 'Spare', iban: 'CZ6508000000192000145399' });
    const south = addBank(services, 'Southbank');
    const twin = addAccount(services, {
      institution_id: south.id,
      name: 'Twin',
      iban: 'CZ65 0800 0000 1920 0014 5399',
    });
    expect(services.accounts.batchUpdate([other.id], { institution_id: fio.id })).toEqual({
      ok: false,
      issues: [{ field: 'account_number', message: 'Account number "4711223344" is used by account "Main"' }],
    });
    expect(services.accounts.batchUpdate([spare.id, twin.id], { institution_id: fio.id })).toEqual({
      ok: false,
      issues: [{ field: 'iban', message: 'IBAN "CZ65 0800 0000 1920 0014 5399" is used by account "Spare"' }],
    });
    expect(services.accounts.get(other.id)?.institution_id).toBe(north.id);
    expect(services.accounts.get(twin.id)?.institution_id).toBe(south.id);
  });

  it('the same numbers are allowed in another institution', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const north = addBank(services, 'Northbank');
    const numbers = { account_number: '4711223344/2010', iban: 'CZ6508000000192000145399' };
    addAccount(services, { institution_id: fio.id, name: 'Main', ...numbers });
    expect(addAccount(services, { institution_id: north.id, name: 'Other', ...numbers })).toMatchObject(numbers);
  });
});
