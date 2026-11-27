#!/usr/bin/env bash
# PreToolUse hook: checks that nothing is left uncommitted, then runs every local check, before a pull request is
# created or marked ready, and before a push to a branch whose pull request is ready, and blocks the command when one
# fails. CI runs only a part of them, so a
# problem is found here.

input=$(cat)
cmd=$(jq -r '.tool_input.command // ""' <<< "$input")

# Only `gh pr create`, `gh pr ready`, and `git push`; `gh pr ready --undo` turns a PR back into a draft and needs no
# checks.
pr='(^|[^[:alnum:]_-])gh pr (create|ready)([^[:alnum:]_-]|$)'
push='(^|[^[:alnum:]_-])git push([^[:alnum:]_-]|$)'
if grep -qE "$pr" <<< "$cmd" && ! grep -q -- '--undo' <<< "$cmd"; then
  pushing=false
elif grep -qE "$push" <<< "$cmd"; then
  pushing=true
else
  exit 0
fi

cd "$(jq -r '.cwd // "."' <<< "$input")" || exit 0
cd "$(git rev-parse --show-toplevel)" || exit 0

# A push is checked only when the pull request of the branch is open and ready: the Quality gate runs on it then,
# without the tests. A branch without a pull request, or with a draft, is pushed as is.
if $pushing && [ "$(gh pr view --json state,isDraft --jq '.state + " " + (.isDraft | tostring)' 2> /dev/null)" != "OPEN false" ]; then
  exit 0
fi

# A branch cannot be renamed once it has a pull request, so its name is checked when the pull request is created.
# The limit is for the whole name, with its prefix (`claude/`).
if grep -qE '(^|[^[:alnum:]_-])gh pr create([^[:alnum:]_-]|$)' <<< "$cmd"; then
  branch=$(git branch --show-current)
  if (( ${#branch} > 35 )); then
    echo "The branch name '$branch' is ${#branch} characters long; the limit is 35. Rename the branch (git branch -m <short-name>), push it, and run the command again." >&2
    exit 2
  fi
fi

# The checks run on the files of the folder, so a change that is not committed would pass here and be missing from
# the pull request. Untracked files count too: a new file left out of a commit is the usual case.
if [ -n "$(git status --porcelain)" ]; then
  {
    echo "There are uncommitted changes, so the command was not run. Commit them, or remove them, and run the command again."
    git status --short
  } >&2
  exit 2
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
      echo "'$check' failed, so the command was not run. Fix it and run the command again."
      tail -n 60 "$log"
    } >&2
    rm -f "$log"
    exit 2
  fi
done
rm -f "$log"
exit 0
