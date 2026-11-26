#!/usr/bin/env bash
# PreToolUse hook: runs every local check before a pull request is created or marked ready, and blocks the command
# when one fails. CI runs only a part of them, so a problem is found here first.

input=$(cat)
cmd=$(jq -r '.tool_input.command // ""' <<< "$input")

# Only `gh pr create` and `gh pr ready`; `gh pr ready --undo` turns a PR back into a draft and needs no checks.
if ! grep -qE '(^|[^[:alnum:]_-])gh pr (create|ready)([^[:alnum:]_-]|$)' <<< "$cmd" || grep -q -- '--undo' <<< "$cmd"; then
  exit 0
fi

cd "$(jq -r '.cwd // "."' <<< "$input")" || exit 0
cd "$(git rev-parse --show-toplevel)" || exit 0

# A branch cannot be renamed once it has a pull request, so its name is checked when the pull request is created.
# The limit is for the whole name, with its prefix (`claude/`).
if grep -qE '(^|[^[:alnum:]_-])gh pr create([^[:alnum:]_-]|$)' <<< "$cmd"; then
  branch=$(git branch --show-current)
  if (( ${#branch} > 35 )); then
    echo "The branch name '$branch' is ${#branch} characters long; the limit is 35. Rename the branch (git branch -m <short-name>), push it, and run the command again." >&2
    exit 2
  fi
fi

# The build goes before e2e, which runs the built app, and after the tests: it rebuilds better-sqlite3 for Electron.
checks=(
  "npm run lint"
  "npm run typecheck"
  "npm run check:circular"
  "npm test"
  "npm run test:seed"
  "npm run build"
  "npm run test:e2e"
)

log=$(mktemp)
for check in "${checks[@]}"; do
  if ! $check > "$log" 2>&1; then
    {
      echo "'$check' failed, so the pull request command was not run. Fix it and run the command again."
      tail -n 60 "$log"
    } >&2
    rm -f "$log"
    exit 2
  fi
done
rm -f "$log"
exit 0
