import type { SearchOption } from '../../base';

export type TimeZoneChoice = {
  name: string;
  country: string | null;
  region: string | null;
  city: string;
  offsets: string[];
};

export const UTC = 'UTC';

export function timeZoneOptions(choices: readonly TimeZoneChoice[]): SearchOption[] {
  return choices.map((zone) =>
    zone.region === null
      ? { value: zone.name, label: zone.city }
      : {
          value: zone.name,
          label: `${zone.region}, ${zone.city}`,
          description: `UTC${zone.offsets.join(' / ')}`,
          keywords: `${zone.country ?? ''} ${zone.name}`,
        },
  );
}
