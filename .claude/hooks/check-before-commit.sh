#!/usr/bin/env bash
# PreToolUse hook of Claude Code; git commands typed by hand do not go through it. Before a `git commit`, it formats
# the changed files, and checks lint, types, and circular dependencies; it blocks the commit when one fails. Lint and
# types keep caches in node_modules/.cache of the checkout, so only what changed is looked at again: a lint rule that
# reads types may still break in a file that did not change, which the Quality gate finds. The gate runs every check
# without caches; `npm run check:full` runs them all here.

input=$(cat)
cmd=$(jq -r '.tool_input.command // ""' <<< "$input")
# A command written on several lines is one command.
cmd=${cmd//\\$'\n'/ }

if ! grep -qE '(^|[^[:alnum:]_-])git[[:space:]]+commit([^[:alnum:]_-]|$)' <<< "$cmd"; then exit 0; fi

cd "$(jq -r '.cwd // "."' <<< "$input")" || exit 0
cd "$(git rev-parse --show-toplevel)" || exit 0

# The files `npm run format` formats, among the changed ones: staged, not staged, and new. Files that are not staged
# yet are formatted too, as a command such as `git add -A && git commit` stages them after this hook.
formatted() {
  grep -E '^((src|electron|tests)/.*\.(ts|tsx)|docs/.*\.md|[^/]*\.md)$' | while IFS= read -r file; do
    if [ -f "$file" ]; then echo "$file"; fi
  done
}
# Paths as they are, not quoted, when they have characters other than ASCII.
git() { command git -c core.quotePath=false "$@"; }
staged=$(git diff --cached --name-only --diff-filter=d | formatted | sort -u)
# A file staged in part is left as it is: staged again after formatting, it would take its unstaged part along.
partial=$(comm -12 <(echo "$staged") <(git diff --name-only --diff-filter=d | sort -u) | grep -v '^$')
changed=$(
  {
    git diff --name-only --diff-filter=d HEAD 2> /dev/null || git diff --cached --name-only --diff-filter=d
    git ls-files --others --exclude-standard
  } | formatted | sort -u | comm -23 - <(echo "$partial")
)
restage=$(comm -23 <(echo "$staged") <(echo "$partial") | grep -v '^$')

if [ -n "$changed" ]; then
  # One file a line, passed whole: a path may have spaces or quotes.
  if ! output=$(tr '\n' '\0' <<< "$changed" | xargs -0 npx --no-install prettier --write --log-level warn -- 2>&1); then
    printf 'The commit was not made: prettier failed.\n%s\n' "$output" >&2
    exit 2
  fi
  # A staged file is staged again with its formatting.
  if [ -n "$restage" ]; then tr '\n' '\0' <<< "$restage" | xargs -0 git add --; fi
fi

cache=node_modules/.cache
mkdir -p "$cache/eslint" "$cache/tsc"
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
# The three run at once. The content strategy keeps the lint cache when git touches a file without changing it.
npm run --silent lint -- --cache --cache-strategy content --cache-location "$cache/eslint/" > "$logs/lint" 2>&1 &
lint=$!
npm run --silent typecheck -- --incremental --tsBuildInfoFile "$cache/tsc/tsconfig.tsbuildinfo" > "$logs/typecheck" 2>&1 &
typecheck=$!
npm run --silent check:circular > "$logs/check:circular" 2>&1 &
circular=$!

failed=()
wait "$lint" || failed+=(lint)
wait "$typecheck" || failed+=(typecheck)
wait "$circular" || failed+=(check:circular)
if [ ${#failed[@]} -eq 0 ]; then
  # A note for Claude: on exit 0, Claude sees only this JSON on stdout.
  if [ -n "$partial" ]; then
    note="Not formatted, as they are staged in part: $(tr '\n' ' ' <<< "$partial" | sed 's/ $//'). Run 'npm run format' after the commit if needed."
    jq -n --arg note "$note" '{hookSpecificOutput: {hookEventName: "PreToolUse", additionalContext: $note}}'
  fi
  exit 0
fi

{
  echo "The commit was not made: ${failed[*]} failed. Fix it and commit again."
  for check in "${failed[@]}"; do
    echo "--- npm run $check"
    tail -n 40 "$logs/$check"
  done
} >&2
exit 2
