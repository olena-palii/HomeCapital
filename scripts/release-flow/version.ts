export type ReleaseKind = 'major' | 'minor' | 'patch';

const KINDS_FROM_THE_HIGHEST_DIGIT: ReleaseKind[] = ['major', 'minor', 'patch'];

function digits(version: string): number[] {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`'${version}' is not a version: it must be MAJOR.MINOR.PATCH.`);
  return version.split('.').map(Number);
}

export function changeKind(branchStartedFrom: string, version: string): ReleaseKind | 'none' | 'lower' {
  const [from, to] = [digits(branchStartedFrom), digits(version)];
  const highestDifferingDigit = from.findIndex((digit, i) => digit !== to[i]);
  if (highestDifferingDigit === -1) return 'none';
  const at = highestDifferingDigit;
  return to[at] > from[at] ? KINDS_FROM_THE_HIGHEST_DIGIT[at] : 'lower';
}

export function nextVersion(mainVersion: string, kind: ReleaseKind): string {
  const at = KINDS_FROM_THE_HIGHEST_DIGIT.indexOf(kind);
  return digits(mainVersion)
    .map((digit, i) => (i < at ? digit : i === at ? digit + 1 : 0))
    .join('.');
}

export function isNextVersion(main: string, version: string): boolean {
  return KINDS_FROM_THE_HIGHEST_DIGIT.some((kind) => nextVersion(main, kind) === version);
}

const PACKAGE_JSON_VERSION = /^( {2}"version": ")([^"]*)/m;
const LOCK_ROOT_PACKAGE_VERSION = /^( {4}"": \{[^{}]*?^ {6}"version": ")([^"]*)/m;
const APP_VERSIONS = [PACKAGE_JSON_VERSION, LOCK_ROOT_PACKAGE_VERSION];

export function readVersion(packageJsonOrLock: string): string {
  const text = packageJsonOrLock;
  const found = APP_VERSIONS.map((pattern) => pattern.exec(text)?.[2]).filter((version) => version !== undefined);
  if (found.length === 0) throw new Error('A package file has no version.');
  if (new Set(found).size > 1)
    throw new Error(`package-lock.json has two versions of the app: ${found.join(' and ')}.`);
  return found[0];
}

export function withVersion(packageJsonOrLock: string, version: string): string {
  const text = packageJsonOrLock;
  return APP_VERSIONS.reduce(
    (result, pattern) => result.replace(pattern, (_, before: string) => before + version),
    text,
  );
}
