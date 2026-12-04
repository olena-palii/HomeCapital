#!/usr/bin/env bash
# PreToolUse hook: checks that nothing is left uncommitted, then runs every local check, before a pull request is
# created or marked ready, and before a push to a branch whose pull request is ready, and blocks the command when one
# fails. CI runs only a part of them, so a
# problem is found here. It also checks that the description of a pull request that is created or edited is the
# changelog section of the version.

input=$(cat)
cmd=$(jq -r '.tool_input.command // ""' <<< "$input")

# Only `gh pr create`, `gh pr ready`, `gh pr edit`, and `git push`; `gh pr ready --undo` turns a PR back into a draft
# and needs no checks, and an edit has only its description checked.
pr='(^|[^[:alnum:]_-])gh pr (create|ready)([^[:alnum:]_-]|$)'
push='(^|[^[:alnum:]_-])git push([^[:alnum:]_-]|$)'
describe='(^|[^[:alnum:]_-])gh pr (create|edit)([^[:alnum:]_-]|$)'
if grep -qE "$pr" <<< "$cmd" && ! grep -q -- '--undo' <<< "$cmd"; then
  pushing=false
elif grep -qE "$push" <<< "$cmd"; then
  pushing=true
elif ! grep -qE "$describe" <<< "$cmd"; then
  exit 0
fi

cd "$(jq -r '.cwd // "."' <<< "$input")" || exit 0
cd "$(git rev-parse --show-toplevel)" || exit 0

# Text without the empty lines before and after it.
trimmed() {
  awk 'NF { found = 1 } found' | awk '{ lines[NR] = $0 } NF { last = NR } END { for (i = 1; i <= last; i++) print lines[i] }'
}

# The description of a pull request is the changelog section of the version and nothing else: no summary, no test
# plan, no "Generated with" line. It is given as a file, with a path written out in the command, so it can be read
# here. An edit that does not touch the description is not checked.
if grep -qE "$describe" <<< "$cmd"; then
  body_flag='(^|[[:space:]])(--body|-b)([[:space:]=]|$)'
  file_flag='(^|[[:space:]])(--body-file|-F)[[:space:]=]+'
  creating=false
  if grep -qE '(^|[^[:alnum:]_-])gh pr create([^[:alnum:]_-]|$)' <<< "$cmd"; then creating=true; fi
  if $creating || grep -qE "$body_flag|$file_flag" <<< "$cmd"; then
    version=$(jq -r .version package.json)
    section=$(awk -v h="## [$version]" 'index($0, h) == 1 { f = 1; next } /^## \[/ { f = 0 } f' CHANGELOG.md | trimmed)
    body_file=$(grep -oE -- "$file_flag[^[:space:]]+" <<< "$cmd" | head -n 1 | sed -E "s/^[[:space:]]*(--body-file|-F)[[:space:]=]+//; s/^[\"']//; s/[\"']$//")
    if [ -z "$section" ]; then
      echo "CHANGELOG.md has no section of $version, so the description cannot be checked. Add the section and run the command again." >&2
      exit 2
    fi
    if [ -z "$body_file" ] || [ ! -f "$body_file" ]; then
      echo "Give the description with --body-file and a path written out in the command (no variable): the changelog section of $version and nothing else." >&2
      exit 2
    fi
    if [ "$(trimmed < "$body_file")" != "$section" ]; then
      {
        echo "The description in '$body_file' is not the changelog section of $version. It must be that section and nothing else:"
        echo "$section"
      } >&2
      exit 2
    fi
  fi
  # An edit, and a create or ready with --undo, need no other check.
  if [ -z "${pushing:-}" ]; then exit 0; fi
fi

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
