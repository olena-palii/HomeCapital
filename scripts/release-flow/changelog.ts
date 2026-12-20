const RELEASE_HEADING = /^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2}) - (.+?)\s*$/;

const UNRELEASED = 'Unreleased';

type SectionUpToTheNextVersionHeading = { version: string; text: string };

function parseIntoPartsThatJoinBackAsTheyWere(changelog: string): {
  intro: string;
  sections: SectionUpToTheNextVersionHeading[];
} {
  const [intro, ...texts] = changelog.split(/^(?=## \[)/m);
  return { intro, sections: texts.map((text) => ({ version: /^## \[([^\]]*)/.exec(text)![1], text })) };
}

const join = (intro: string, sections: SectionUpToTheNextVersionHeading[]): string =>
  intro + sections.map(({ text }) => text).join('');

const notesBelowTheHeadingOf = (text: string): string => text.slice(text.indexOf('\n') + 1 || text.length).trim();

type NoVersionTakesTheSectionInProgress = null;

export function takeSection(
  changelog: string,
  version: string | NoVersionTakesTheSectionInProgress,
): { section: string | null; rest: string } {
  const { intro, sections } = parseIntoPartsThatJoinBackAsTheyWere(changelog);
  const sectionInProgress = () => sections.find((section) => section.version === UNRELEASED);
  const own = sections.find((section) => section.version === version) ?? sectionInProgress();
  return {
    section: own?.text ?? null,
    rest: join(
      intro,
      sections.filter((section) => section !== own),
    ),
  };
}

export function placeSection(
  changelogWithoutTheSection: string,
  section: string,
  version: string,
  dateOrTheOneItHas?: string,
): string {
  const { intro, sections } = parseIntoPartsThatJoinBackAsTheyWere(changelogWithoutTheSection);
  const [heading] = section.split('\n', 1);
  const [, , was, name] = RELEASE_HEADING.exec(heading) ?? [];
  const inProgressKeepsItsHeading = !name;
  const text = inProgressKeepsItsHeading
    ? section
    : `## [${version}] - ${dateOrTheOneItHas ?? was} - ${name}${section.slice(heading.length)}`;
  return join(intro, [{ version, text: `${text.trimEnd()}\n${sections.length > 0 ? '\n' : ''}` }, ...sections]);
}

export function changelogDate(dayInLocalTimeZone: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = dayInLocalTimeZone;
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

export function releaseOf(changelog: string, version: string): { name: string; notes: string } | null {
  const text = parseIntoPartsThatJoinBackAsTheyWere(changelog).sections.find(
    (section) => section.version === version,
  )?.text;
  const name = text && RELEASE_HEADING.exec(text.split('\n', 1)[0])?.[3];
  return name ? { name, notes: notesBelowTheHeadingOf(text) } : null;
}

export function changelogProblems(changelog: string, mainBelowIt: string, version: string): string[] {
  const problems: string[] = [];
  const { sections } = parseIntoPartsThatJoinBackAsTheyWere(changelog);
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

  const released = new Set(
    parseIntoPartsThatJoinBackAsTheyWere(mainBelowIt).sections.map((section) => section.version),
  );
  const here = new Set(sections.map((section) => section.version));
  const lost = [...released].filter((name) => !here.has(name));
  if (lost.length > 0) problems.push(`CHANGELOG.md has lost the sections of main: ${lost.join(', ')}.`);
  const unknown = [...here].filter((name) => name !== version && name !== UNRELEASED && !released.has(name));
  if (unknown.length > 0) {
    problems.push(`CHANGELOG.md has sections that are neither of this version nor on main: ${unknown.join(', ')}.`);
  }
  return problems;
}
