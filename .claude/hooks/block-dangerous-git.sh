

#!/usr/bin/env bash
# PreToolUse hook — blocks Bash commands

cmd=$(jq -r '.tool_input.command // ""')

if echo "$cmd" | grep -qE "git push (--force|-f)"; then
  echo 'Force push is forbidden.' >&2
  exit 2
fi

if echo "$cmd" | grep -qE "git branch (-D|--delete)"; then
  echo 'Delete branch is forbidden.' >&2
  exit 2
fi

if echo "$cmd" | grep -qE "git reset"; then
  echo 'Git reset is forbidden.' >&2
  exit 2
fi

exit 0

