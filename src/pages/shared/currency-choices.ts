const PAGE_SIZE_OF_EVERY_CURRENCY = Number.MAX_SAFE_INTEGER;

export async function currencyChoices(): Promise<{ code: string; name: string }[]> {
  const [all, defaults] = await Promise.all([
    window.api.currencies.list({ size: PAGE_SIZE_OF_EVERY_CURRENCY }),
    window.api.currencies.defaultCodes(),
  ]);
  const byCode = new Map(all.items.map((c) => [c.code, { code: c.code, name: c.name }]));
  const others = [...byCode.keys()].filter((code) => !defaults.includes(code)).sort();
  return [...defaults, ...others].flatMap((code) => byCode.get(code) ?? []);
}
