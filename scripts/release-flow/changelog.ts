/** The heading of a release: `## [0.84.0] - 2026-12-11 - Built-in Rules`. */
const HEADING = /^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2}) - (.+?)\s*$/;

const UNRELEASED = 'Unreleased';

/** A part of the changelog that starts with `## [<version>]` and goes up to the next one. */
type Section = { version: string; text: string };

/**
 * The parts of a changelog. Joined, they are the text as it was.
 * @param changelog - the text of CHANGELOG.md.
 */
function parse(changelog: string): { intro: string; sections: Section[] } {
  const [intro, ...texts] = changelog.split(/^(?=## \[)/m);
  return { intro, sections: texts.map((text) => ({ version: /^## \[([^\]]*)/.exec(text)![1], text })) };
}

const join = (intro: string, sections: Section[]): string => intro + sections.map(({ text }) => text).join('');

/** The text of a section below its heading. */
const notesOf = (text: string): string => text.slice(text.indexOf('\n') + 1 || text.length).trim();

/**
 * Takes the section of a release out of a changelog.
 * @param changelog - the text of CHANGELOG.md.
 * @param version - the version of the release; without its section, or without a version, the section in progress is
 *   taken.
 * @returns the section, or null when there is none, and the changelog without it.
 */
export function takeSection(changelog: string, version: string | null): { section: string | null; rest: string } {
  const { intro, sections } = parse(changelog);
  const own =
    sections.find((section) => section.version === version) ??
    sections.find((section) => section.version === UNRELEASED);
  return {
    section: own?.text ?? null,
    rest: join(
      intro,
      sections.filter((section) => section !== own),
    ),
  };
}

/**
 * Puts the section of a release on top of a changelog.
 * @param changelog - the changelog without the section.
 * @param section - the section; one in progress keeps its heading.
 * @param version - the number for its heading.
 * @param date - the date for its heading, `YYYY-MM-DD`; by default, the one it has.
 */
export function placeSection(changelog: string, section: string, version: string, date?: string): string {
  const { intro, sections } = parse(changelog);
  const [heading] = section.split('\n', 1);
  const [, , was, name] = HEADING.exec(heading) ?? [];
  const text = name ? `## [${version}] - ${date ?? was} - ${name}${section.slice(heading.length)}` : section;
  return join(intro, [{ version, text: `${text.trimEnd()}\n${sections.length > 0 ? '\n' : ''}` }, ...sections]);
}

/**
 * A day as the changelog writes it.
 * @param day - the day, in the time zone of this computer.
 */
export function changelogDate(day: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

/**
 * What a release is called and what it brings: the title and the description of its pull request.
 * @param changelog - the text of CHANGELOG.md.
 * @param version - the version of the release.
 * @returns null when the changelog has no section of the version with a right heading.
 */
export function releaseOf(changelog: string, version: string): { name: string; notes: string } | null {
  const text = parse(changelog).sections.find((section) => section.version === version)?.text;
  const name = text && HEADING.exec(text.split('\n', 1)[0])?.[3];
  return name ? { name, notes: notesOf(text) } : null;
}

/**
 * What is wrong in the changelog of a release.
 * @param changelog - the changelog of the release.
 * @param main - the changelog the release goes on top of.
 * @param version - the version of the release.
 * @returns one sentence for each problem.
 */
export function changelogProblems(changelog: string, main: string, version: string): string[] {
  const problems: string[] = [];
  const { sections } = parse(changelog);
  const own = sections.find((section) => section.version === version);
  if (!own) {
    problems.push(`CHANGELOG.md has no section of ${version}: add '## [${version}] - <date> - <name>' on top.`);
  } else {
    const release = releaseOf(changelog, version);
    if (!release) {
      problems.push(`The heading of ${version} in CHANGELOG.md is not '## [${version}] - <date> - <name>'.`);
    } else if (!release.notes) {
      problems.push(`The section of ${version} in CHANGELOG.md is empty.`);
    }
  }
  if (sections.some((section) => section.version === UNRELEASED)) {
    problems.push(`CHANGELOG.md has an [Unreleased] section: move its entries to the section of ${version}.`);
  } else if (own && sections[0] !== own) {
    problems.push(`The section of ${version} is not on top of CHANGELOG.md.`);
  }

  const released = new Set(parse(main).sections.map((section) => section.version));
  const here = new Set(sections.map((section) => section.version));
  const lost = [...released].filter((name) => !here.has(name));
  if (lost.length > 0) problems.push(`CHANGELOG.md has lost the sections of main: ${lost.join(', ')}.`);
  const unknown = [...here].filter((name) => name !== version && name !== UNRELEASED && !released.has(name));
  if (unknown.length > 0) {
    problems.push(`CHANGELOG.md has sections that are neither of this version nor on main: ${unknown.join(', ')}.`);
  }
  return problems;
}
