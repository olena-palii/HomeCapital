/** The digit of the version a release changes, from the highest one. */
export type ReleaseKind = 'major' | 'minor' | 'patch';

const KINDS: ReleaseKind[] = ['major', 'minor', 'patch'];

/**
 * The digits of a version.
 * @param version - `MAJOR.MINOR.PATCH`.
 * @returns the three numbers; throws when the text is no version.
 */
function digits(version: string): number[] {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`'${version}' is not a version: it must be MAJOR.MINOR.PATCH.`);
  return version.split('.').map(Number);
}

/**
 * The kind of a change of version: the highest digit that differs, however far it went.
 * @param base - the version the branch started from.
 * @param version - the version of the branch.
 * @returns the digit, `none` when the versions are equal, or `lower` when the version went back.
 */
export function changeKind(base: string, version: string): ReleaseKind | 'none' | 'lower' {
  const [from, to] = [digits(base), digits(version)];
  const at = from.findIndex((digit, i) => digit !== to[i]);
  if (at === -1) return 'none';
  return to[at] > from[at] ? KINDS[at] : 'lower';
}

/**
 * The version of the next release of a kind.
 * @param version - the version of main.
 * @param kind - the digit that grows by 1; the lower ones become 0.
 */
export function nextVersion(version: string, kind: ReleaseKind): string {
  const at = KINDS.indexOf(kind);
  return digits(version)
    .map((digit, i) => (i < at ? digit : i === at ? digit + 1 : 0))
    .join('.');
}

/**
 * Whether a version can be released right after another one.
 * @param main - the version of main.
 * @param version - the version to check.
 */
export function isNextVersion(main: string, version: string): boolean {
  return KINDS.some((kind) => nextVersion(main, kind) === version);
}

/** The version of the app itself in `package.json` and, the second one, in `package-lock.json`. */
const APP_VERSIONS = [/^( {2}"version": ")([^"]*)/m, /^( {4}"": \{[^{}]*?^ {6}"version": ")([^"]*)/m];

/**
 * The version of the app in a package file.
 * @param text - `package.json` or `package-lock.json`.
 * @returns the version; throws when the file has none, or two different ones.
 */
export function readVersion(text: string): string {
  const found = APP_VERSIONS.map((pattern) => pattern.exec(text)?.[2]).filter((version) => version !== undefined);
  if (found.length === 0) throw new Error('A package file has no version.');
  if (new Set(found).size > 1)
    throw new Error(`package-lock.json has two versions of the app: ${found.join(' and ')}.`);
  return found[0];
}

/**
 * A package file with another version of the app; nothing else of it changes.
 * @param text - `package.json` or `package-lock.json`.
 * @param version - the new version.
 */
export function withVersion(text: string, version: string): string {
  return APP_VERSIONS.reduce(
    (result, pattern) => result.replace(pattern, (_, before: string) => before + version),
    text,
  );
}
