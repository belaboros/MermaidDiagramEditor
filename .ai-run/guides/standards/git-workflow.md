# Git Workflow

**Project**: mermaid-diagram-editor · **Stack**: TypeScript, vanilla DOM + mermaid 11.17.2 · **Scope**: branch names, commit subjects, merge policy and their recovery steps; exact gate commands live in `.ai-run/guides/quality-gates.md`, the MR adapter in `.ai-run/guides/project.md`

## Branch Naming Convention

- base branch: main

### Rules
- R1. Agree a branch name with the user before creating one: the history holds `main` alone and no hook or CI checks branch names. Evidence: `git branch -a`, `git log --oneline`

## Commit Message Format

```
Imperative subject with a capitalised verb, no ticket key or type prefix (e.g. `Add layout block writer and reader`); planning commits `<feature-slug>: add planning artifacts`; AI-assisted commits end with a Co-Authored-By trailer

[optional body: why the change, not what it does]
```

Examples: `Add layout block writer and reader`, `Reapply an unsaved arrangement after a changed-on-disk refusal`, `Fix review findings: delay download URL revoke, test no-FSA open path`

### Rules
- R1. Write the subject as one imperative sentence starting with a capitalised verb (Add, Fix, Restore, Reapply), with no ticket key or type prefix; this is a convention, no hook checks it. Evidence: `git log --oneline -20`
- R2. Commit SDLC planning artifacts with the subject `<feature-slug>: add planning artifacts`. Evidence: git log 61a3948, cc70858
- R3. End an AI-assisted commit message with a `Co-Authored-By:` trailer naming the model. Evidence: `git log --format='%(trailers:key=Co-Authored-By)'`

## Merge Strategy

### Rules
- R1. Ask the user how to integrate a branch: the history so far is linear commits on `main` with no merge commits, and nothing enforces a strategy. Evidence: `git log --merges` (empty); no .github directory, no hooks

## Anti-Patterns

| Do not | Do instead | Why |
|---|---|---|
| Mix unrelated changes in one commit | one commit per logical change | revert and review stay scoped |
| Force-push a shared branch with `--force` | `git push --force-with-lease` after a rebase, and only on your own branch | a teammate's commits survive |

## Troubleshooting

| Issue | Fix |
|---|---|
| Branch was cut from the wrong base | `git rebase --onto main <old-base> <branch>`, then `git push --force-with-lease` |
| Subject does not follow the format | last commit: `git commit --amend`; older commits: `git rebase -i main` with `reword`; then `git push --force-with-lease` |
| Rebase conflicts on `main` | resolve file by file, `git add`, `git rebase --continue`; `git rebase --abort` to restart; never resolve by taking one side wholesale |
