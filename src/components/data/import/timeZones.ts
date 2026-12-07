import type { SearchOption } from '../../base';

/** A zone of the catalog the field of the time zone offers: the shape of `TimeZoneChoice` of the main process. */
export type TimeZoneChoice = {
  /** The IANA name: `Europe/Prague`. */
  name: string;
  /** The country of the zone; none for `UTC`. */
  country: string | null;
  /** The first part of the name: `Europe`; none for `UTC`. */
  region: string | null;
  /** The last part of the name: `Prague`. */
  city: string;
  /** What the zone is ahead of UTC in winter and in summer, the lower first, each once. */
  offsets: string[];
};

/** The zone a format without one reads its files in. */
export const UTC = 'UTC';

/**
 * The options of the field of the time zone, in the order of the catalog: `Europe, Prague` with its offsets after it,
 * `UTC+01:00 / +02:00`, and `UTC` alone.
 * @param choices - every zone of the catalog.
 */
export function timeZoneOptions(choices: readonly TimeZoneChoice[]): SearchOption[] {
  return choices.map((zone) =>
    zone.region === null
      ? { value: zone.name, label: zone.city }
      : {
          value: zone.name,
          label: `${zone.region}, ${zone.city}`,
          description: `UTC${zone.offsets.join(' / ')}`,
          // The search also finds a zone by its country and its name.
          keywords: `${zone.country ?? ''} ${zone.name}`,
        },
  );
}
