import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const TOOL_DIRECTIVE = /^\s*(eslint-disable|eslint-enable|@ts-expect-error|@ts-ignore)\b/;
const TRIPLE_SLASH_REFERENCE = /^\/\/\/\s*<reference\s/;
const STRIPPED_EXTENSIONS = ['.ts', '.tsx'];
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', 'dist-electron', 'release', '.git']);

type Range = { pos: number; end: number };

const isToolDirective = (comment: string) =>
  TRIPLE_SLASH_REFERENCE.test(comment) || TOOL_DIRECTIVE.test(comment.replace(/^\/\/|^\/\*+/, ''));

function commentRanges(source: ts.SourceFile): Range[] {
  const text = source.getFullText();
  const seen = new Map<number, Range>();
  const add = (ranges: ts.CommentRange[] | undefined) => {
    for (const range of ranges ?? []) seen.set(range.pos, { pos: range.pos, end: range.end });
  };
  const visit = (node: ts.Node) => {
    if (node.kind !== ts.SyntaxKind.JsxText) {
      add(ts.getLeadingCommentRanges(text, node.getFullStart()));
      add(ts.getTrailingCommentRanges(text, node.getEnd()));
    }
    node.getChildren(source).forEach(visit);
  };
  visit(source);
  add(ts.getLeadingCommentRanges(text, source.getEnd()));
  return [...seen.values()].filter((range) => !isToolDirective(text.slice(range.pos, range.end)));
}

function emptyJsxExpressions(source: ts.SourceFile, comments: Range[]): Range[] {
  const found: Range[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxExpression(node) && node.expression === undefined) {
      const holdsComment = comments.some((range) => range.pos >= node.getStart(source) && range.end <= node.getEnd());
      if (holdsComment) found.push({ pos: node.getStart(source), end: node.getEnd() });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

export function stripComments(fileName: string, text: string): string {
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const comments = commentRanges(source);
  const jsx = emptyJsxExpressions(source, comments);
  const insideJsx = (range: Range) => jsx.some((outer) => range.pos >= outer.pos && range.end <= outer.end);
  const cuts = [...jsx, ...comments.filter((range) => !insideJsx(range))].sort((a, b) => b.pos - a.pos);
  let out = text;
  for (const { pos, end } of cuts) out = cutWithItsLine(out, pos, end);
  return out;
}

function cutWithItsLine(text: string, pos: number, end: number): string {
  const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
  const lineEnd = text.indexOf('\n', end);
  const before = text.slice(lineStart, pos);
  const after = text.slice(end, lineEnd === -1 ? text.length : lineEnd);
  if (before.trim() === '' && after.trim() === '') {
    return text.slice(0, lineStart) + text.slice(lineEnd === -1 ? text.length : lineEnd + 1);
  }
  return text.slice(0, before.trim() === '' ? pos : pos - (before.length - before.trimEnd().length)) + text.slice(end);
}

export function codeTokens(fileName: string, text: string): string[] {
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const tokens: string[] = [];
  const visit = (node: ts.Node) => {
    if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return;
    if (ts.isJsxExpression(node) && node.expression === undefined) return;
    const children = node.getChildren(source);
    if (children.length === 0) {
      const token = node.getText(source).trim();
      if (token !== '') tokens.push(node.kind === ts.SyntaxKind.JsxText ? token.replace(/\s+/g, ' ') : token);
    }
    children.forEach(visit);
  };
  visit(source);
  return tokens;
}

const sameTokens = (a: string[], b: string[]) => a.length === b.length && a.every((token, i) => token === b[i]);

function filesUnder(path: string): string[] {
  if (statSync(path).isFile()) return STRIPPED_EXTENSIONS.some((ext) => path.endsWith(ext)) ? [path] : [];
  return readdirSync(path)
    .filter((name) => !SKIPPED_FOLDERS.has(name))
    .flatMap((name) => filesUnder(join(path, name)));
}

if (process.argv[1]?.endsWith('strip-comments.ts')) {
  const paths = process.argv.slice(2);
  if (paths.length === 0) {
    console.error('Usage: tsx scripts/strip-comments.ts <file or folder>...; then run Prettier on them.');
    process.exit(1);
  }
  let changed = 0;
  for (const file of paths.flatMap(filesUnder)) {
    const text = readFileSync(file, 'utf8');
    const stripped = stripComments(file, text);
    if (!sameTokens(codeTokens(file, text), codeTokens(file, stripped))) {
      console.error(`${file}: the code would change; left as it is.`);
      process.exitCode = 1;
      continue;
    }
    if (stripped !== text) {
      writeFileSync(file, stripped);
      changed++;
    }
  }
  console.log(`Comments removed from ${changed} files.`);
}
