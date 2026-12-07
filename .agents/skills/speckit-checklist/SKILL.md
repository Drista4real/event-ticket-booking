---
name: "speckit-checklist"
description: "Generate a custom checklist for the current feature based on user requirements."
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/checklist.md"
  version: "1.4.5"
---

# Requirements checklist

Create a reviewer-owned checklist that evaluates how clearly, completely, consistently and measurably the requirements describe the requested behavior. Phrase each item as a question about what the spec defines. Implementation steps and runtime test cases belong elsewhere.

## Prepare

1. Use the user's scope and requested output path. Resolve the feature and template with .specify/scripts/powershell/check-prerequisites.ps1 -Json -Template checklist-template when a shell is available. Otherwise use the named feature and .specify/templates/checklist-template.md. Read the relevant spec and only the plan, contract, tasks or constitution sections that affect the review.
2. Ask focused questions only when scope or a consequential decision is still unclear and the user allows clarification. Record a real gap as a question instead of inventing a requirement.
3. If .specify/extensions.yml exists, check enabled hooks under before_checklist and after_checklist at the respective stages. Report invalid configuration. Surface optional hooks, run and await applicable mandatory hooks, and leave conditional hooks to the hook executor.

## Write and verify

- Use the shared checklist template for title, purpose, feature link, reviewer ownership and scope headings. Write in the project's language. Use the user-specified path or FEATURE_DIR/checklists/<domain>.md. Append to an existing checklist without changing past items.
- Number unchecked items sequentially as - [ ] CHK001, continuing existing IDs. A completed checkbox records a reviewer's decision about requirements quality.
- Cover the relevant primary, alternate, boundary, recovery and nonfunctional cases. For each important acceptance criterion, carry its observable outcome and any exact threshold into the question. Preserve meaningful quantities and distinctions, including explicit absence of an outcome.
- Include a source requirement, acceptance criterion, task or section reference in at least 80% of items. Mark uncovered requirements [Gap], unclear ones [Ambiguity], inconsistent ones [Conflict], and assumptions [Assumption]. Consolidate duplicates and prioritize consequential gaps.
- Verify that the checklist stays in scope, asks about requirements, and contains specific evidence a reviewer can locate. Leave generated items unchecked and report the output path.

Example: Has AC-04 defined the maximum reconnect delay and stated which data remains visible while the session is unavailable? [Measurability, Spec AC-04]
