type IsoDate = string;
type IsoTime = string;
type IanaZone = string;

export type DateTime = { date: IsoDate; time: IsoTime };

const DAY = 24 * 60 * 60 * 1000;
const NOON: IsoTime = '12:00:00';

const wallClockFormatsByZone = new Map<IanaZone, Intl.DateTimeFormat>();

function wallClockFormatOf(zone: IanaZone): Intl.DateTimeFormat {
  let format = wallClockFormatsByZone.get(zone);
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
    wallClockFormatsByZone.set(zone, format);
  }
  return format;
}

function utcOffsetMs(zone: IanaZone, instant: number): number {
  const parts = Object.fromEntries(
    wallClockFormatOf(zone)
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return wall - Math.floor(instant / 1000) * 1000;
}

function wallClockAsUtcMs(date: IsoDate, time: IsoTime): number {
  return Date.parse(`${date}T${time}Z`);
}

export function toUtc(wallDate: IsoDate, wallTime: IsoTime, zone: IanaZone): DateTime {
  const wall = wallClockAsUtcMs(wallDate, wallTime);
  if (zone === 'UTC') return utcDateTimeOf(wall);
  const offsetADayBefore = utcOffsetMs(zone, wall - DAY);
  const offsetADayAfter = utcOffsetMs(zone, wall + DAY);
  const offsetUnchanged = offsetADayBefore === offsetADayAfter;
  const instantsWritingThisWallClock = offsetUnchanged
    ? [wall - offsetADayBefore]
    : [wall - offsetADayBefore, wall - offsetADayAfter].filter(
        (instant) => wall - utcOffsetMs(zone, instant) === instant,
      );
  const clockWentForwardOverIt = instantsWritingThisWallClock.length === 0;
  const earliestInstant = clockWentForwardOverIt ? wall - offsetADayBefore : Math.min(...instantsWritingThisWallClock);
  return utcDateTimeOf(earliestInstant);
}

function utcDateTimeOf(instant: number): DateTime {
  const iso = new Date(instant).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) };
}

export function fromUtc(unixSeconds: number, zone: IanaZone): DateTime {
  const instant = unixSeconds * 1000;
  return utcDateTimeOf(instant + utcOffsetMs(zone, instant));
}

export function offsetOf(zone: IanaZone, date: IsoDate): string {
  const minutes = utcOffsetMs(zone, wallClockAsUtcMs(date, NOON)) / 60_000;
  const sign = minutes < 0 ? '-' : '+';
  const whole = Math.abs(minutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${sign}${pad(Math.floor(whole / 60))}:${pad(whole % 60)}`;
}
