const GREY_BELOW_SATURATION = 0.25;
const PICKED_SATURATION = 0.7;
const PICKED_LIGHTNESS = 0.48;
const HUE_STEP_DEGREES = 5;
const FAR_ENOUGH_SHARE_OF_LARGEST_DISTANCE = 0.8;
const HEX_COLOR_ANY_CASE = /^#[0-9a-fA-F]{6}$/;
const NO_OTHER_HUE_DISTANCE = 180;

type Degrees = number;
type ZeroToOne = number;

function hueOf(hex: string): { hue: Degrees; saturation: ZeroToOne } | undefined {
  if (!HEX_COLOR_ANY_CASE.test(hex)) return undefined;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  return { hue: (hue + 360) % 360, saturation };
}

function hexOf(hue: Degrees, saturation: ZeroToOne, lightness: ZeroToOne): string {
  const a = saturation * Math.min(lightness, 1 - lightness);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    const value = lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

const hueDistanceAroundWheel = (a: Degrees, b: Degrees): Degrees => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

export function distinctColor(existing: readonly string[], random: () => ZeroToOne = Math.random): string {
  const huesToKeepAwayFrom = existing.flatMap((color) => {
    const found = hueOf(color);
    return found && found.saturation >= GREY_BELOW_SATURATION ? [found.hue] : [];
  });
  const randomStart = random() * HUE_STEP_DEGREES;
  const tried: { hue: Degrees; distance: Degrees }[] = [];
  for (let hue = randomStart; hue < 360; hue += HUE_STEP_DEGREES) {
    const distance =
      huesToKeepAwayFrom.length === 0
        ? NO_OTHER_HUE_DISTANCE
        : Math.min(...huesToKeepAwayFrom.map((other) => hueDistanceAroundWheel(hue, other)));
    tried.push({ hue, distance });
  }
  const largest = Math.max(...tried.map((t) => t.distance));
  const far = tried.filter((t) => t.distance >= largest * FAR_ENOUGH_SHARE_OF_LARGEST_DISTANCE);
  const { hue } = far[Math.min(far.length - 1, Math.floor(random() * far.length))];
  return hexOf(hue, PICKED_SATURATION, PICKED_LIGHTNESS);
}
