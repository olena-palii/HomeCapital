import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

export type CommentFound = { file: string; line: number; text: string };

const HASH_COMMENTED = ['.yml', '.yaml', '.sh'];
const SCANNED_AS_JS = ['.js', '.mjs', '.cjs'];
const SHEBANG = /^#!/;
const SHELLCHECK_DIRECTIVE = /^#\s*shellcheck\s+\S+.*\s--\s+\S/;

const extensionOf = (file: string) => file.slice(file.lastIndexOf('.'));

function hashComments(file: string, text: string): CommentFound[] {
  const found: CommentFound[] = [];
  text.split('\n').forEach((line, index) => {
    const start = hashOutsideQuotes(line);
    if (start === -1) return;
    const comment = line.slice(start);
    if (index === 0 && SHEBANG.test(comment)) return;
    if (SHELLCHECK_DIRECTIVE.test(comment)) return;
    found.push({ file, line: index + 1, text: comment.trim() });
  });
  return found;
}

function hashOutsideQuotes(line: string): number {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quote) {
      if (char === '\\' && quote === '"') i++;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '#' && (i === 0 || /\s/.test(line[i - 1]))) return i;
  }
  return -1;
}

function scannedComments(file: string, text: string, variant: ts.LanguageVariant): CommentFound[] {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, variant, text);
  const found: CommentFound[] = [];
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    if (kind !== ts.SyntaxKind.SingleLineCommentTrivia && kind !== ts.SyntaxKind.MultiLineCommentTrivia) continue;
    const line = text.slice(0, scanner.getTokenStart()).split('\n').length;
    found.push({ file, line, text: scanner.getTokenText().split('\n')[0] });
  }
  return found;
}

function patternComments(file: string, text: string, pattern: RegExp): CommentFound[] {
  return [...text.matchAll(pattern)].map((match) => ({
    file,
    line: text.slice(0, match.index).split('\n').length,
    text: match[0].split('\n')[0],
  }));
}

export function commentsOf(file: string, text: string): CommentFound[] {
  const extension = extensionOf(file);
  if (HASH_COMMENTED.includes(extension)) return hashComments(file, text);
  if (SCANNED_AS_JS.includes(extension)) return scannedComments(file, text, ts.LanguageVariant.Standard);
  if (extension === '.css') return patternComments(file, text, /\/\*[\s\S]*?\*\//g);
  if (extension === '.html') return patternComments(file, text, /<!--[\s\S]*?-->/g);
  return [];
}

const CHECKED_FILES = ['*.yml', '*.yaml', '*.sh', '*.js', '*.mjs', '*.cjs', '*.css', '*.html'];

function trackedFiles(): string[] {
  return execFileSync('git', ['ls-files', '--', ...CHECKED_FILES], { encoding: 'utf8' }).split('\n').filter(Boolean);
}

if (process.argv[1]?.endsWith('check-comments.ts')) {
  const found = trackedFiles().flatMap((file) => commentsOf(file, readFileSync(file, 'utf8')));
  for (const { file, line, text } of found) console.error(`${file}:${line}  ${text}`);
  if (found.length > 0) {
    console.error(`${found.length} comments: put the reason in a name, a step name, a test, or docs/.`);
    process.exit(1);
  }
  console.log('No comments in YAML, shell, JS, CSS, or HTML files.');
}
