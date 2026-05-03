---
name: write-a-skill
description: Create new agent skills with proper structure, progressive disclosure, and bundled resources. Use when user wants to create, write, or build a new skill.
---

# Writing Skills

## Process

1. **Gather requirements** - ask user about:
   - What task/domain does the skill cover?
   - What specific use cases should it handle?
   - Does it need executable scripts or just instructions?
   - Any reference materials to include?

2. **Draft the skill** - create:
   - SKILL.md with concise instructions
   - Additional reference files if content exceeds 100 lines
   - Utility scripts if deterministic operations needed

3. **Review with user** - present draft and ask:
   - Does this cover your use cases?
   - Anything missing or unclear?
   - Should any section be more/less detailed?

## Skill Structure

```
your-skill-name/
├── SKILL.md                # Required - main skill file
├── scripts/                # Optional - executable code
│   ├── process_data.py     # Example
│   └── validate.sh         # Example
├── references/             # Optional - documentation
│   ├── api-guide.md        # Example
│   └── examples/           # Example
└── assets/                 # Optional - templates, etc.
    └── report-template.md  # Example
```

- Meant to be copied and filled in mechanically → call it a template.
- Meant to be studied for shape/tone, then written fresh → call it an example. 

## SKILL.md Template

Pick the template closest to the skill's shape:

- [`minimal-skill-template.md`](assets/minimal-skill-template.md) — one-paragraph guidance, no steps (e.g. `grill-me`).
- [`workflow-skill-template.md`](assets/workflow-skill-template.md) — numbered steps with a Definition of done per step (e.g. `plan`).
- [`iterative-skill-template.md`](assets/iterative-skill-template.md) — has small-step loop (e.g. `tdd`, `refactor`).
- Custom — if none of the above fit, create a new structure but keep it concise.

## Description Requirements

Give your agent just enough info to know: What capability this skill provides. When/why to trigger it (specific keywords, contexts, file types). Max 1024 chars


**Good example**:

```
Extract text and tables from PDF files, fill forms, merge documents. Use when working with PDF files or when user mentions PDFs, forms, or document extraction. Do NOT trigger for non-PDF files.
```

**Bad example**:

```
Helps with documents.
```

The bad example gives your agent no way to distinguish this from other document skills.

## When to Add Scripts

Add utility scripts when:

- Operation is deterministic (validation, formatting)
- Same code would be generated repeatedly
- Errors need explicit handling

Scripts save tokens and improve reliability vs generated code.

## When to Split Files

Split into separate files when:

- SKILL.md exceeds 100 lines
- Content has distinct domains (finance vs sales schemas)
- Advanced features are rarely needed

Split docs into `references/` and templates/examples into `assets/`.

## Review Checklist

After drafting, verify:

- [ ] Description includes triggers ("Use when...")
- [ ] SKILL.md under 100 lines
- [ ] No time-sensitive info
- [ ] Consistent terminology
- [ ] Concrete examples included