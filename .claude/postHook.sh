#!/bin/bash
# PostToolUse hook: runs after Edit/Write to surface typecheck and lint errors to Claude

cd "$(dirname "$0")/.." || exit 1

OUTPUT=""
EXIT=0

TC_OUTPUT=$(npm run typecheck 2>&1)
if [ $? -ne 0 ]; then
  OUTPUT+="## TypeCheck: Errors\n\`\`\`\n${TC_OUTPUT}\n\`\`\`\n\n"
  EXIT=2
else 
  OUTPUT+="## TypeCheck: OK\n\n"
fi

LINT_OUTPUT=$(npm run lint 2>&1)
if [ $? -ne 0 ]; then
  OUTPUT+="## Lint: Errors\n\`\`\`\n${LINT_OUTPUT}\n\`\`\`\n"
  EXIT=2
else 
  OUTPUT+="## Lint: OK\n\n"
fi

printf "%b" "$OUTPUT"
exit $EXIT
