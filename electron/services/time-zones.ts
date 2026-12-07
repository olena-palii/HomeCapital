import type { InferSelectModel } from 'drizzle-orm';
import type { countries, ReadRepository, timeZones } from '@db';
import { offsetOf } from './core';

type TimeZoneRow = InferSelectModel<typeof timeZones>;
type CountryRow = InferSelectModel<typeof countries>;

/** The name of the zone without a country, listed first. */
export const UTC = 'UTC';

export const errorTimeZone = 'Time zone is not recognized';

/** A zone of the catalog as the fields that pick one show it. */
export type TimeZoneChoice = {
  /** The IANA name: `Europe/Prague`. */
  name: string;
  /** The English name of its country; none for `UTC`. */
  country: string | null;
  /** The first part of the name, with spaces: `Europe`, `America`; none for `UTC`. */
  region: string | null;
  /** The last part of the name, with spaces: `Prague`, `New York`. */
  city: string;
  /** What the zone is ahead of UTC on 1 January and on 1 July of this year, the lower first, each once. */
  offsets: string[];
};

/** A part of a zone name as words: `New_York` is `New York`. */
function spaced(part: string): string {
  return part.replace(/_/g, ' ');
}

/** `+01:00` or `-05:00` as minutes, for ordering. */
function minutesOf(offset: string): number {
  const [hours, minutes] = offset.slice(1).split(':').map(Number);
  return (offset.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
}

/** The offsets of a zone on 1 January and on 1 July of a year, the lower first, each once. */
function offsetsOf(zone: string, year: number): string[] {
  const offsets = new Set([offsetOf(zone, `${year}-01-01`), offsetOf(zone, `${year}-07-01`)]);
  return [...offsets].sort((a, b) => minutesOf(a) - minutesOf(b));
}

/** The time zones of the tz database: a fixed catalog the app provides, read only, with no page. */
export class TimeZoneService {
  constructor(
    private readonly repository: ReadRepository<TimeZoneRow>,
    private readonly countries: ReadRepository<CountryRow>,
    private readonly now: () => Date,
  ) {}

  /**
   * Every zone of the catalog, for the fields that pick one.
   * @returns `UTC` first, then the zones in the alphabetical order of their region and city.
   */
  choices(): TimeZoneChoice[] {
    const countryNames = new Map(
      this.countries.export({ selection: {}, sort: [] }).map((c) => [c.code, c.name] as const),
    );
    const year = this.now().getUTCFullYear();
    const zones = this.repository.export({ selection: {}, sort: [{ column: 'name', order: 'asc' }] });
    const choices = zones.map((zone) => ({
      name: zone.name,
      country: zone.country_code ? (countryNames.get(zone.country_code) ?? null) : null,
      region: zone.name.includes('/') ? spaced(zone.name.split('/')[0]) : null,
      city: spaced(zone.name.slice(zone.name.lastIndexOf('/') + 1)),
      offsets: offsetsOf(zone.name, year),
    }));
    const byPlace = (a: TimeZoneChoice, b: TimeZoneChoice) =>
      `${a.region}, ${a.city}`.localeCompare(`${b.region}, ${b.city}`);
    return [...choices.filter((z) => z.name === UTC), ...choices.filter((z) => z.name !== UTC).sort(byPlace)];
  }

  /**
   * The zone of the computer, for a file no format fits and a new format.
   * @returns its name when the catalog has it, `UTC` otherwise.
   */
  local(): string {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return this.has(zone) ? zone : UTC;
  }

  /**
   * Whether the catalog has a zone.
   * @param name - the IANA name.
   * @returns true when it does.
   */
  has(name: string): boolean {
    return this.repository.find({ name }).length > 0;
  }
}
