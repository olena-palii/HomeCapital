#!/usr/bin/env bash
# PreToolUse hook of Claude Code; git commands typed by hand do not go through it. `gh pr ready` and `gh pr merge` are
# blocked: `npm run pr:ready` and `npm run pr:merge` bring main in and check the release first. Before a pull request
# is created, and before a push to a branch whose pull request is ready, it runs the release check
# (`npm run check:release`) and blocks the command when it fails. It also checks that the description of a pull
# request that is created or edited is the changelog section of the version.
#
# Lint, types, and circular dependencies are checked, with caches, before each commit (check-before-commit.sh). The
# Quality gate on GitHub runs every check without caches, the tests, the build, and e2e included, on a pull request
# that is ready; a pull request is merged only when it passed. `npm run check:full` runs them all here.

input=$(cat)
cmd=$(jq -r '.tool_input.command // ""' <<< "$input")
# A command written on several lines is one command.
cmd=${cmd//\\$'\n'/ }

# Every `gh pr <name>` of the command, with its arguments.
gh_pr() {
  grep -oE "(^|[^[:alnum:]_-])gh[[:space:]]([^;&|]*[[:space:]])?pr[[:space:]]+($1)([^[:alnum:]_-][^;&|]*|$)" <<< "$cmd"
}

if [ -n "$(gh_pr merge)" ]; then
  echo "'gh pr merge' does not check whether main has moved. Use 'npm run pr:merge' on the branch of the pull request, and only when the user asked to merge." >&2
  exit 2
fi
# `gh pr ready --undo` turns a pull request back into a draft and needs no checks.
if gh_pr ready | grep -qv -- '--undo'; then
  echo "'gh pr ready' does not bring main in. Use 'npm run pr:ready' on the branch of the pull request, and only when the user asked to mark it ready." >&2
  exit 2
fi

creating=$(gh_pr create)
describing=$(gh_pr 'create|edit')
pushing=$(grep -E '(^|[^[:alnum:]_-])git push([^[:alnum:]_-]|$)' <<< "$cmd")
if [ -z "$describing$pushing" ]; then exit 0; fi

cd "$(jq -r '.cwd // "."' <<< "$input")" || exit 0
cd "$(git rev-parse --show-toplevel)" || exit 0

# Text without the empty lines before and after it.
trimmed() {
  awk 'NF { found = 1 } found' | awk '{ lines[NR] = $0 } NF { last = NR } END { for (i = 1; i <= last; i++) print lines[i] }'
}

# The description of a pull request is the changelog section of the version and nothing else: no summary, no test
# plan, no "Generated with" line. It is given as a file, with a path written out in the command, so it can be read
# here. An edit that does not touch the description is not checked.
body_flag='(^|[[:space:]])(--body|-b)([[:space:]=]|$)'
file_flag='(^|[[:space:]])(--body-file|-F)[[:space:]=]+'
if [ -n "$creating" ] || { [ -n "$describing" ] && grep -qE "$body_flag|$file_flag" <<< "$cmd"; }; then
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

# A branch cannot be renamed once it has a pull request, so its name is checked when the pull request is created.
# The limit is for the whole name, with its prefix (`claude/`).
if [ -n "$creating" ]; then
  branch=$(git branch --show-current)
  if (( ${#branch} > 35 )); then
    echo "The branch name '$branch' is ${#branch} characters long; the limit is 35. Rename the branch (git branch -m <short-name>), push it, and run the command again." >&2
    exit 2
  fi
  # Its version is preliminary: only `npm run pr:ready` gives it the one on top of main.
  check=(npm run --silent check:release -- --preliminary)
elif [ -n "$pushing" ]; then
  # A push is checked only when the pull request of the branch is open and ready: the Quality gate runs on it then.
  # A branch without a pull request, or with a draft, is pushed as is.
  if [ "$(gh pr view --json state,isDraft --jq '.state + " " + (.isDraft | tostring)' 2> /dev/null)" != "OPEN false" ]; then
    exit 0
  fi
  check=(npm run --silent check:release)
else
  exit 0
fi

if ! output=$("${check[@]}" 2>&1); then
  printf 'The command was not run.\n%s\n' "$output" >&2
  exit 2
fi
exit 0
