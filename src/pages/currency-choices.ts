/** Page size that lists every currency. */
const ALL = Number.MAX_SAFE_INTEGER;

/**
 * Every currency with its name, for a field that picks any currency.
 * @returns the default currencies first in default order, then the others A→Z.
 */
export async function currencyChoices(): Promise<{ code: string; name: string }[]> {
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  const [all, defaults] = await Promise.all([
    window.api.currencies.list({ size: ALL }),
    window.api.currencies.defaultCodes(),
  ]);
  const byCode = new Map(all.items.map((c) => [c.code, { code: c.code, name: c.name }]));
  const others = [...byCode.keys()].filter((code) => !defaults.includes(code)).sort();
  return [...defaults, ...others].flatMap((code) => byCode.get(code) ?? []);
}
