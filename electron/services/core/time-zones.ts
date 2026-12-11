/** A date and a time: `YYYY-MM-DD` and `HH:mm:ss`. */
export type DateTime = { date: string; time: string };

const DAY = 24 * 60 * 60 * 1000;

const formats = new Map<string, Intl.DateTimeFormat>();

/** The format that writes an instant as the wall clock of a zone, made once per zone. */
function formatOf(zone: string): Intl.DateTimeFormat {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formats.set(zone, format);
  }
  return format;
}

/** What a zone is ahead of UTC at an instant, in milliseconds. */
function offsetAt(zone: string, instant: number): number {
  const parts = Object.fromEntries(
    formatOf(zone)
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return wall - Math.floor(instant / 1000) * 1000;
}

/** A date and a time as milliseconds of the same wall clock in UTC. */
function wallOf(date: string, time: string): number {
  return Date.parse(`${date}T${time}Z`);
}

/**
 * Reads a date and a time as the wall clock of a zone and answers them in UTC.
 * @param date - `YYYY-MM-DD`.
 * @param time - `HH:mm:ss`.
 * @param zone - the IANA name of the zone.
 * @returns the date and the time in UTC.
 */
export function toUtc(date: string, time: string, zone: string): DateTime {
  const wall = wallOf(date, time);
  // UTC is never ahead of itself.
  if (zone === 'UTC') return isoOf(wall);
  // Offsets run from -12:00 to +14:00, so the instant lies within a day of the wall clock, and a zone changes its
  // offset at most once in that time: the offsets a day either side are the only two candidates.
  const before = offsetAt(zone, wall - DAY);
  const after = offsetAt(zone, wall + DAY);
  // The earlier instant that writes this wall clock; when none does, the clock went forward over it. An offset that
  // does not change in those two days is the only one.
  const found =
    before === after
      ? [wall - before]
      : [wall - before, wall - after].filter((instant) => wall - offsetAt(zone, instant) === instant);
  return isoOf(found.length ? Math.min(...found) : wall - before);
}

/** An instant as its date and time in UTC. */
function isoOf(instant: number): DateTime {
  const iso = new Date(instant).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) };
}

/**
 * What a zone is ahead of UTC at noon of a date.
 * @param zone - the IANA name of the zone.
 * @param date - `YYYY-MM-DD`.
 * @returns the offset as `+01:00` or `-05:00`.
 */
export function offsetOf(zone: string, date: string): string {
  const minutes = offsetAt(zone, wallOf(date, '12:00:00')) / 60_000;
  const sign = minutes < 0 ? '-' : '+';
  const whole = Math.abs(minutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${sign}${pad(Math.floor(whole / 60))}:${pad(whole % 60)}`;
}
