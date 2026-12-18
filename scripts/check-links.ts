// Checks the links between the docs: every relative link names a file that exists, and a `#heading` names a heading
// of that file. `npm run check:links` fails on a broken one.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** A broken link: where it is, what it says, and why it is broken. */
export type BrokenLink = { file: string; line: number; link: string; problem: 'no such file' | 'no such heading' };

/**
 * The docs whose links are checked, relative to the root: the READMEs, the changelog, and every doc but the designs of
 * the releases (`docs/design/design-*.md`) and `docs/plans`.
 */
export function docFiles(root: string): string[] {
  const docs = fs
    .readdirSync(path.join(root, 'docs'), { recursive: true, encoding: 'utf8' })
    .map((file) => path.join('docs', file).split(path.sep).join('/'))
    .filter((file) => file.endsWith('.md'))
    // The designs of the releases and the plans keep their decisions as they were made; user-interface.md describes
    // the interface as it is.
    .filter((file) => !/^docs\/plans\//.test(file) && !/^docs\/design\/design-/.test(file));
  return ['README.md', 'CHANGELOG.md', 'electron/README.md', 'src/README.md', ...docs.sort()].filter((file) =>
    fs.existsSync(path.join(root, file)),
  );
}

/**
 * The anchor GitHub gives a heading: lower case, without punctuation, spaces as hyphens.
 * @param heading - the text of the heading, without its `#`.
 */
export function slugOf(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** The lines of a doc outside code blocks, with inline code taken out. */
function proseLines(text: string): string[] {
  let fenced = false;
  return text.split('\n').map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      return '';
    }
    return fenced ? '' : line.replace(/`[^`]*`/g, '');
  });
}

/** The anchors of the headings of a doc; a repeated heading gets `-1`, `-2`, as on GitHub. */
function anchorsOf(text: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const heading = !fenced && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const slug = slugOf(heading[1]);
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    anchors.add(count === 0 ? slug : `${slug}-${count}`);
  }
  return anchors;
}

/** `[text](target)` and `![text](target)`, with an optional title after the target. */
const LINK = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

/**
 * The broken links of the docs.
 * @param root - the folder of the project.
 * @param files - the docs to check, relative to the root; those of `docFiles` when not given.
 * @returns every broken link, in the order of the files and their lines.
 */
export function checkLinks(root: string, files: string[] = docFiles(root)): BrokenLink[] {
  const broken: BrokenLink[] = [];
  const anchors = new Map<string, Set<string>>();
  const anchorsAt = (file: string) => {
    let known = anchors.get(file);
    if (!known) {
      known = anchorsOf(fs.readFileSync(file, 'utf8'));
      anchors.set(file, known);
    }
    return known;
  };
  for (const file of files) {
    const own = path.join(root, file);
    proseLines(fs.readFileSync(own, 'utf8')).forEach((line, index) => {
      for (const [, link] of line.matchAll(LINK)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue;
        const [target, anchor] = link.split('#');
        const linked = target ? path.resolve(path.dirname(own), decodeURI(target)) : own;
        const at = { file, line: index + 1, link };
        if (!fs.existsSync(linked)) broken.push({ ...at, problem: 'no such file' });
        else if (anchor && linked.endsWith('.md') && !anchorsAt(linked).has(decodeURI(anchor).toLowerCase()))
          broken.push({ ...at, problem: 'no such heading' });
      }
    });
  }
  return broken;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const broken = checkLinks(root);
  for (const { file, line, link, problem } of broken) console.error(`${file}:${line}: ${link}: ${problem}`);
  if (broken.length > 0) {
    console.error(`${broken.length} broken link${broken.length === 1 ? '' : 's'}`);
    process.exit(1);
  }
  console.log(`Links checked: ${docFiles(root).length} docs`);
}
