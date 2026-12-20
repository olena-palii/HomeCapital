import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type BrokenLink = { file: string; line: number; link: string; problem: 'no such file' | 'no such heading' };

const GIT_IGNORED_TEMPORARY_DOCS = /^docs\/(plans|design)\//;

export function docFiles(root: string): string[] {
  const docs = fs
    .readdirSync(path.join(root, 'docs'), { recursive: true, encoding: 'utf8' })
    .map((file) => path.join('docs', file).split(path.sep).join('/'))
    .filter((file) => file.endsWith('.md'))
    .filter((file) => !GIT_IGNORED_TEMPORARY_DOCS.test(file));
  return ['README.md', 'CHANGELOG.md', 'electron/README.md', 'src/README.md', ...docs.sort()].filter((file) =>
    fs.existsSync(path.join(root, file)),
  );
}

export function slugOf(headingWithoutHashes: string): string {
  return headingWithoutHashes
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

const CODE_FENCE = /^\s*(```|~~~)/;

function proseLines(text: string): string[] {
  let fenced = false;
  return text.split('\n').map((line) => {
    if (CODE_FENCE.test(line)) {
      fenced = !fenced;
      return '';
    }
    return fenced ? '' : line.replace(/`[^`]*`/g, '');
  });
}

function githubAnchorsOf(text: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let fenced = false;
  for (const line of text.split('\n')) {
    if (CODE_FENCE.test(line)) fenced = !fenced;
    const heading = !fenced && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const slug = slugOf(heading[1]);
    const earlierSameHeadings = seen.get(slug) ?? 0;
    seen.set(slug, earlierSameHeadings + 1);
    anchors.add(earlierSameHeadings === 0 ? slug : `${slug}-${earlierSameHeadings}`);
  }
  return anchors;
}

const URL_WITH_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const LINK_OR_IMAGE_WITH_OPTIONAL_TITLE = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

export function checkLinks(root: string, files: string[] = docFiles(root)): BrokenLink[] {
  const broken: BrokenLink[] = [];
  const anchors = new Map<string, Set<string>>();
  const anchorsAt = (file: string) => {
    let known = anchors.get(file);
    if (!known) {
      known = githubAnchorsOf(fs.readFileSync(file, 'utf8'));
      anchors.set(file, known);
    }
    return known;
  };
  for (const file of files) {
    const own = path.join(root, file);
    proseLines(fs.readFileSync(own, 'utf8')).forEach((line, index) => {
      for (const [, link] of line.matchAll(LINK_OR_IMAGE_WITH_OPTIONAL_TITLE)) {
        if (URL_WITH_SCHEME.test(link)) continue;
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
