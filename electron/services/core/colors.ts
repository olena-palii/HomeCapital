/** Saturation below which a color counts as grey and has no hue to keep away from. */
const GREY_SATURATION = 0.25;
/** Saturation and lightness of a picked color: clearly colored, readable on white and as a badge. */
const PICKED_SATURATION = 0.7;
const PICKED_LIGHTNESS = 0.48;
/** Hues tried, this many degrees apart, from a random start. */
const HUE_STEP = 5;
/** Share of the largest distance a hue may fall short of and still be picked, so picks differ from each other. */
const NEAR_BEST = 0.8;

/**
 * Hue and saturation of a color.
 * @param hex - `#rrggbb`, any case.
 * @returns the hue in degrees and the saturation 0-1; `undefined` for text that is not such a color.
 */
function hueOf(hex: string): { hue: number; saturation: number } | undefined {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return undefined;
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

/**
 * `#rrggbb` of a color given by hue, saturation, and lightness.
 * @param hue - degrees.
 * @param saturation - 0-1.
 * @param lightness - 0-1.
 */
function hexOf(hue: number, saturation: number, lightness: number): string {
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

/** Distance of two hues around the color wheel, 0-180. */
const hueDistance = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/**
 * A new clearly colored, never grey, color whose hue is far from the hues of the given colors: one of the hues at
 * least `NEAR_BEST` of the largest distance away, picked at random, so two picks for the same colors differ.
 * @param existing - colors already used; grey ones and text that is not a color are left out.
 * @param random - 0-1, for where the hues tried start and which of the far hues is picked; `Math.random` by default.
 * @returns `#rrggbb` in lower case.
 */
export function distinctColor(existing: readonly string[], random: () => number = Math.random): string {
  const hues = existing.flatMap((color) => {
    const found = hueOf(color);
    return found && found.saturation >= GREY_SATURATION ? [found.hue] : [];
  });
  const start = random() * HUE_STEP;
  const tried: { hue: number; distance: number }[] = [];
  for (let hue = start; hue < 360; hue += HUE_STEP)
    tried.push({ hue, distance: hues.length === 0 ? 180 : Math.min(...hues.map((other) => hueDistance(hue, other))) });
  const largest = Math.max(...tried.map((t) => t.distance));
  const far = tried.filter((t) => t.distance >= largest * NEAR_BEST);
  const { hue } = far[Math.min(far.length - 1, Math.floor(random() * far.length))];
  return hexOf(hue, PICKED_SATURATION, PICKED_LIGHTNESS);
}
