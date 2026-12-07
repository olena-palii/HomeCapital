import { afterEach, describe, it, expect } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient } from '../rates/helpers';

function newServices() {
  return createServices(memoryDb(), new FakeRatesClient());
}

describe('TimeZoneService: choices', () => {
  it('choices answer UTC first, then the zones in the alphabetical order of their region and city', () => {
    const choices = newServices().timeZones.choices();
    expect(choices[0].name).toBe('UTC');
    const rest = choices.slice(1);
    expect(rest.length).toBeGreaterThan(400);
    const place = (z: (typeof rest)[0]) => `${z.region}, ${z.city}`;
    const places = rest.map(place);
    expect(places).toEqual([...places].sort((a, b) => a.localeCompare(b)));
    expect(places[0]).toBe('Africa, Abidjan');
    expect(places.indexOf('Europe, Kyiv')).toBeLessThan(places.indexOf('Europe, Prague'));
  });
});

describe('TimeZoneService: a zone', () => {
  const choices = newServices().timeZones.choices();
  const zone = (name: string) => choices.find((z) => z.name === name)!;

  it('a zone has its name, its country, its region, and its city: Europe/Prague, Czechia, Europe, Prague', () => {
    expect(zone('Europe/Prague')).toMatchObject({
      name: 'Europe/Prague',
      country: 'Czechia',
      region: 'Europe',
      city: 'Prague',
    });
  });

  it('a city of several words is written with spaces: New York', () => {
    expect(zone('America/New_York')).toMatchObject({ region: 'America', city: 'New York', country: 'United States' });
    expect(zone('America/Argentina/Buenos_Aires')).toMatchObject({ region: 'America', city: 'Buenos Aires' });
  });

  it('a zone with summer time answers two offsets, the lower first, and a zone without it one', () => {
    expect(zone('Europe/Prague').offsets).toEqual(['+01:00', '+02:00']);
    expect(zone('America/New_York').offsets).toEqual(['-05:00', '-04:00']);
    expect(zone('Australia/Sydney').offsets).toEqual(['+10:00', '+11:00']);
    expect(zone('Asia/Dubai').offsets).toEqual(['+04:00']);
  });

  it('UTC has no country and the offset +00:00', () => {
    expect(zone('UTC')).toEqual({ name: 'UTC', country: null, region: null, city: 'UTC', offsets: ['+00:00'] });
  });

  it('every zone of the catalog is known to the runtime', () => {
    const unknown = choices.filter((z) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: z.name });
        return false;
      } catch {
        return true;
      }
    });
    expect(unknown).toEqual([]);
  });
});

describe('TimeZoneService: local', () => {
  const computerZone = process.env.TZ;
  afterEach(() => {
    if (computerZone === undefined) delete process.env.TZ;
    else process.env.TZ = computerZone;
  });

  it('local answers the zone of the computer, and UTC when the catalog does not have it', () => {
    const { timeZones } = newServices();
    process.env.TZ = 'Asia/Tokyo';
    expect(timeZones.local()).toBe('Asia/Tokyo');
    process.env.TZ = 'Etc/GMT+5';
    expect(timeZones.local()).toBe('UTC');
  });
});
