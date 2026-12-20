import type { InferSelectModel } from 'drizzle-orm';
import type { countries, ReadRepository, timeZones } from '@db';
import { offsetOf } from './core';

type TimeZoneRow = InferSelectModel<typeof timeZones>;
type CountryRow = InferSelectModel<typeof countries>;

export const UTC = 'UTC';

export const errorTimeZone = 'Time zone is not recognized';

export type TimeZoneChoice = {
  name: string;
  country: string | null;
  region: string | null;
  city: string;
  offsets: string[];
};

function underscoresAsSpaces(part: string): string {
  return part.replace(/_/g, ' ');
}

function minutesOfOffset(offset: string): number {
  const [hours, minutes] = offset.slice(1).split(':').map(Number);
  return (offset.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
}

const STANDARD_AND_DAYLIGHT_TIME_IN_EITHER_HEMISPHERE = ['01-01', '07-01'];

function offsetsOf(zone: string, year: number): string[] {
  const offsets = new Set(
    STANDARD_AND_DAYLIGHT_TIME_IN_EITHER_HEMISPHERE.map((day) => offsetOf(zone, `${year}-${day}`)),
  );
  return [...offsets].sort((a, b) => minutesOfOffset(a) - minutesOfOffset(b));
}

export class TimeZoneService {
  constructor(
    private readonly repository: ReadRepository<TimeZoneRow>,
    private readonly countries: ReadRepository<CountryRow>,
    private readonly now: () => Date,
  ) {}

  choices(): TimeZoneChoice[] {
    const countryNames = new Map(
      this.countries.export({ selection: {}, sort: [] }).map((c) => [c.code, c.name] as const),
    );
    const year = this.now().getUTCFullYear();
    const zones = this.repository.export({ selection: {}, sort: [{ column: 'name', order: 'asc' }] });
    const choices = zones.map((zone) => ({
      name: zone.name,
      country: zone.country_code ? (countryNames.get(zone.country_code) ?? null) : null,
      region: zone.name.includes('/') ? underscoresAsSpaces(zone.name.split('/')[0]) : null,
      city: underscoresAsSpaces(zone.name.slice(zone.name.lastIndexOf('/') + 1)),
      offsets: offsetsOf(zone.name, year),
    }));
    const byPlace = (a: TimeZoneChoice, b: TimeZoneChoice) =>
      `${a.region}, ${a.city}`.localeCompare(`${b.region}, ${b.city}`);
    return [...choices.filter((z) => z.name === UTC), ...choices.filter((z) => z.name !== UTC).sort(byPlace)];
  }

  local(): string {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return this.has(zone) ? zone : UTC;
  }

  has(name: string): boolean {
    return this.repository.find({ name }).length > 0;
  }
}
