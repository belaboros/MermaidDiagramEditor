# AGENTS.md

Primary AI entrypoint for `mermaid-diagram-editor`. Load the relevant `.ai-run/guides/` file before changing code.

## Guide Imports

<!-- ai-run-init:guide-imports start -->
| Category | Guide Path | Purpose |
|---|---|---|
| Project | `.ai-run/guides/project.md` | Project identity, tracker and source control |
| Quality | `.ai-run/guides/quality-gates.md` | Quality gates and how to run them |
| architecture | `.ai-run/guides/architecture/architecture.md` | Module boundaries, the open and save pipelines, and where new checks go |
| data | `.ai-run/guides/data/layout-file-format.md` | The stored layout block grammar and file encoding round-trip |
| development | `.ai-run/guides/development/development-practices.md` | Error reporting as values, async click handling, id conventions, the Mermaid pin |
| integration | `.ai-run/guides/integration/external-integrations.md` | Mermaid parse/render and the File System Access API |
| security | `.ai-run/guides/security/security-practices.md` | Output safety for file-derived text and input refusal before render |
| standards | `.ai-run/guides/standards/git-workflow.md` | Commit subject and trailer conventions |
| testing | `.ai-run/guides/testing/testing-patterns.md` | Vitest vs Playwright placement, the __mde test hook, fixtures and browser stubs |
<!-- ai-run-init:guide-imports end -->

## Task Classifier

<!-- ai-run-init:task-classifier start -->
| Category | User Intent | Example Requests | P0 Guide | P1 Guide |
|---|---|---|---|---|
| architecture | change how files are opened, rendered, restored or saved; add a refusal; add a module | "support a new flowchart construct", "change what happens when a file fails to open" | `.ai-run/guides/architecture/architecture.md` | - |
| data | change what is stored in or read from the .mmd file | "store an extra per-node value", "keep a file's line endings on save" | `.ai-run/guides/data/layout-file-format.md` | - |
| development | write or change a function that can fail, an async toolbar action, or upgrade Mermaid | "upgrade the Mermaid library", "make a new action report failures" | `.ai-run/guides/development/development-practices.md` | - |
| integration | call Mermaid, read or write local files, handle browsers without file access | "read a new property from Mermaid's parser", "change how the file is written" | `.ai-run/guides/integration/external-integrations.md` | - |
| security | show text from a file on the page or change validation | "show the node label in a message" | `.ai-run/guides/security/security-practices.md` | - |
| standards | commit, branch or integrate changes | "what should the commit message look like" | `.ai-run/guides/standards/git-workflow.md` | - |
| testing | write or fix unit or e2e tests | "add a test for a new refusal", "test saving without file access" | `.ai-run/guides/testing/testing-patterns.md` | - |
<!-- ai-run-init:task-classifier end -->

## Critical Rules

<!-- ai-run-init:critical-rules start -->
| Rule | Trigger | Action |
|---|---|---|
| Check Guides First | ANY task | Match request to category and load the P0 guide before searching broadly |
| Testing | "write tests" / "run tests" | ONLY then |
| Git Operations | "commit" / "push" / "PR" / "MR" | Only then; load `.ai-run/guides/standards/git-workflow.md` |
| Shell | ANY shell command | Use bash/Linux-compatible syntax |
| Change the mermaid version only as an exact pin and re-run the spike spec | upgrading or changing Mermaid | load `.ai-run/guides/development/development-practices.md` |
| Change the stored layout block only through scanBlock, withLayout and readLayout | changing what is saved into the .mmd file | load `.ai-run/guides/data/layout-file-format.md` |
| Put file-derived text into the page with textContent through say, not innerHTML | showing a message or file text on the page | load `.ai-run/guides/security/security-practices.md` |
<!-- ai-run-init:critical-rules end -->

## Behavioral Defaults

<!-- ai-run-init:behavioral-defaults start -->
Behavioral guidelines to reduce common LLM coding mistakes. The Critical Rules above take precedence where they differ.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask; in an unattended run, record the assumption where the run records its decisions.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing before you go on.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals; write or run tests only as the Critical Rules allow:
- "Add validation" → "Name the invalid inputs it must reject and how each is checked"
- "Fix the bug" → "Reproduce it, then show it no longer happens"
- "Refactor X" → "Show the behavior is the same before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

Source: [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills).
<!-- ai-run-init:behavioral-defaults end -->

## Commands

<!-- ai-run-init:commands start -->
| Need | Source Guide | Source Evidence | Notes |
|---|---|---|---|
| Quality gates (type-check, test) | `.ai-run/guides/quality-gates.md` | each gate's Run, Pass and Fail in the guide | Load guide before running |
| Git / review workflow | .ai-run/guides/standards/git-workflow.md | git history and project context | Load guide before git operations |
<!-- ai-run-init:commands end -->
