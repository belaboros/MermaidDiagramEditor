# Session: Setting Up Deterministic Quality Gates (Rules, Hooks, Linters, Checkers)

**Date:** 2026-12-04
**Repository:** `mermaid-diagram-editor`
**Note:** Tool calls and their outputs are left out. Only the user's messages and the assistant's text replies are kept.

---

## User

Review this git repository.
- How well are the hooks, linters, checkers, validators are set up.

My goal: I want to prevent commiting code which is unhealthy,
 - does not fulfill maintainability, extendability
 - does not meet the high-cohesion and low-coupling criteria
 - high cyclomatic complexity
 - unhealthy efferent coupling
 - unhealthy afferent coupling
 - the generated TypeScript/JavaScript source-code is not up-to the modern best-practices

## Assistant

I'll start by checking what quality tooling the repo has today.

No git hooks, no linter, no formatter, no CI. Next I'll measure the code itself (gates, coupling, complexity) so the advice rests on real numbers.

Gates pass and coupling looks healthy, with no cycles. Next I'll check what the current setup misses: type errors in tests/e2e, and cyclomatic complexity measured with a throwaway ESLint in the scratchpad. The repo stays untouched.

An important finding: tsconfig.json has no `"strict": true`. That explains the 90 `no-unnecessary-condition` hits, since null checks are off. Next I'll measure what strict mode and a tests/e2e type-check would turn up.

Correction: the project uses TypeScript 7, where `strict` is on by default. So src is already strict. My scratch ESLint ran on TS 5, which inflated the count. I'll re-run with strict set explicitly and check whether the test errors are anything besides missing Node types.

I reviewed the repo's quality tooling. In short, **almost nothing stops unhealthy code from being committed today.** The code itself is in fairly good shape, but the only automated checks are type-checking and unit tests, and nothing runs them before a commit. I didn't change the repo; every measurement below ran on a copy in the scratchpad.

### What exists today

| Check | Status |
|---|---|
| Git hooks (husky, lefthook, `core.hooksPath`) | ❌ None |
| CI pipeline | ❌ None in the repo |
| Linter (ESLint, Biome, oxlint) | ❌ None |
| Formatter (Prettier, Biome) | ❌ None |
| Complexity, coupling, duplication or dead-code checks | ❌ None |
| Claude Code hooks (`.claude/settings.json` only enables a plugin) | ❌ None, which matters because AI writes much of this code |
| Type-check (`tsc`, TypeScript 7, so `strict` is on by default) | ✅ Passes, but **only covers `src/`** |
| Unit tests (Vitest, 115 tests) | ✅ Pass, but no coverage thresholds, and `passWithNoTests: true` lets an empty run pass |
| End-to-end tests (Playwright) | ✅ Present, run by hand only |

### What the code looks like when measured

**Cyclomatic and cognitive complexity.** Limits used: cyclomatic 10, cognitive 15. Six functions break them:

| Function | Cyclomatic | Cognitive |
|---|---|---|
| `translatePath` (geometry.ts:79) | 21 | **36** |
| click handler (app.ts:139) | 21 | 20 |
| `scanBlock` (layout.ts:19) | 15 | 28 |
| `renderView` (mermaidAdapter.ts:116) | 17 | 21 |
| `DiagramView` constructor (view.ts:59) | 13 | – |
| `edgeCurve` (geometry.ts:32) | 11 | – |

`createApp` (app.ts:48) is also 227 lines long, which is a cohesion smell: one closure owns too many jobs.

**Coupling.** This is healthy, with no import cycles.
- **Efferent (outgoing dependencies):** `app` imports 9 modules, which is fine for the module that wires everything together. `main` imports 6, but only to expose the `window.__mde` test hook.
- **Afferent (incoming dependencies):** the most-depended-on modules are `model` and `geometry` (4 each). They have no dependencies of their own, which is the right way round.

The risk is that nothing *keeps* it this way.

**Modern TypeScript practice.** I ran the strictest typescript-eslint rule set (`strictTypeChecked`). It reports about 55 issues, mainly:
- template strings that interpolate values that aren't strings (11)
- confusing `void` expressions (11)
- unsafe `any` flowing into calls (8)
- unnecessary conditions (5)
- non-null assertions (2)
- deprecated APIs (2)

Turning on `noUncheckedIndexedAccess` and related flags adds 15 type errors.

**Tests and e2e specs are never type-checked.** Including them gives 25 errors. Most are missing `@types/node`, but four are real type mismatches, for example view.spec.ts:19, where a fake `OpenedDiagram` lacks `onDisk`, `bom` and `utf8`.

### Recommended setup

**1. Tools, one per goal**

| Goal | Tool |
|---|---|
| Modern TypeScript practice | ESLint + `typescript-eslint` `strictTypeChecked` + `stylisticTypeChecked`, and `eslint-plugin-unicorn` (optional) |
| Complexity and size | ESLint rules `complexity` (10), `max-depth` (3), `max-params` (4), `max-lines-per-function` (~60), `max-lines` per file (~300), plus `sonarjs/cognitive-complexity` (15) |
| Maintainability smells | `eslint-plugin-sonarjs` recommended rules |
| Efferent and afferent coupling, cohesion | `dependency-cruiser` (details below) |
| Duplication | `jscpd`, with a threshold such as 3% |
| Dead exports and unused dependencies | `knip` |
| Formatting | Prettier (or Biome as formatter only) |
| Types everywhere | A `tsconfig` for `tests/`, `e2e/` and config files, with `@types/node`, `noUncheckedIndexedAccess`, `noImplicitOverride` and `exactOptionalPropertyTypes` |
| Test health | Vitest coverage thresholds; remove `passWithNoTests` |

`dependency-cruiser` covers the coupling goals:
- forbid import cycles and orphan modules
- enforce layer rules, so pure modules (`model`, `geometry`, `layout`, `positions`, `decode`, `headers`) can never import `mermaid`, the DOM-facing modules (`view`, `app`) or `fsa`
- cap how many modules any one module may import
- report instability (outgoing ÷ all dependencies) with `--metrics`

The layer rules matter most for high cohesion and low coupling.

**2. When the checks run**
- **Pre-commit** (via lefthook or husky + lint-staged; keep it fast): Prettier, ESLint on staged files, `tsc` over the whole project.
- **Pre-push:** unit tests with coverage, `dependency-cruiser`, `knip`, `jscpd`.
- **CI:** the same checks again, plus e2e. Local hooks can be skipped with `git commit --no-verify`, so CI is the only check that can't be bypassed.
- **Claude Code hooks:** a hook that runs after each file edit (`PostToolUse`) runs ESLint and `tsc` on the changed file, so AI-written code is corrected while it's being written, not at commit time.

**3. Two caveats**
- **TypeScript 7 and ESLint.** The repo pins `typescript ~7.0.2`, the native compiler. typescript-eslint's type-aware rules need the classic TypeScript API. I ran them with a separate TypeScript 5 install and they worked. Before committing to this setup, check whether typescript-eslint supports TypeScript 7 yet; if not, plan for a separate TypeScript 5 or 6 install just for ESLint.
- **Turning it on without blocking work.** If complexity 10 is enforced at once, the six functions above block every commit. Either refactor them first (`translatePath` and `scanBlock` are the worst), or start with warnings plus a baseline and tighten the limits over time.

Once the tooling exists, the quality-gates guide (`.ai-run/guides/quality-gates.md`) should list the new checks, so agents run them as well.

**[Claude]** Do you want me to implement this? If so, should I fix the six complexity hotspots first and enforce the limits strictly, or add everything as warnings with a baseline and tighten later?

---

## User

`/sdlc-factory:knowledge-foundation`

## Assistant

Using knowledge-foundation to onboard the repo. First, the workspace scan.

The previous run finished, so I'm starting a new one.

Stage 1 audit started (run `20261204T084950Z`). The auditor is reading the repo and gathering rule evidence. I'll continue when it reports back.

The audit found nothing that stops the run. Moving to the next step.

The previous run's answers are still valid, so most settings can be reused. Before asking, I'll save a draft that carries them over.

**Stage 2: project settings.** Here is what was detected, with where each value came from. Correct anything that's wrong.

| # | Setting | Detected value | Source |
|---|---|---|---|
| 1 | Project | `mermaid-diagram-editor` / `MermaidDiagramEditor` / no project key | package.json, git remote |
| 2 | Tracker | not configured | no tracker found; your 2026-12-01 answer |
| 3 | Ticket adapter | not configured | follows from 2 |
| 4 | Source control | GitHub, `origin` = github.com/belaboros/MermaidDiagramEditor, `main`, PR | git remote |
| 5 | PR adapter | `gh` CLI (`gh pr create --base main …`) | existing project.md |
| 6 | Complexity field | skipped (no tracker) | – |
| 7 | Git conventions | Subject: imperative, starts with a capitalised verb, no ticket key; `Co-Authored-By` trailer on AI-assisted commits. Branch pattern: none. Merge strategy: not stated (history is linear) | git log; your 2026-12-01 answer |
| 8 | Gates | **type-check** `npx tsc` (src/ only), **test** `npm test`. Full run: `npx tsc && npm test`, plus `npm run e2e` (optional) | package.json, tsconfig.json |

Please answer these, by number or `as detected` with exceptions:

1. **[knowledge-foundation · settings]** Should items 2 and 7 stay as they were on 2026-12-01: no tracker, no branch pattern, no stated merge strategy? If you want to declare a merge strategy now, choose squash, rebase or merge commit.

2. **[knowledge-foundation · settings]** Code-health gates: lint, format, complexity, coupling, static analysis.

   Nothing in the repo provides any of these, and this skill only documents gates whose commands already exist. It doesn't install tools or hooks. Options:
   - **(a)** Leave them not configured for this run. Add the tooling (ESLint with complexity and sonarjs rules, dependency-cruiser, Prettier, pre-commit hooks, CI) as a separate task, then run the knowledge harvester so the new gates reach the guides. **This is my recommendation.**
   - **(b)** Stop this run now and add the tooling first, then run foundation again.
   - **(c)** Something else.

3. **[knowledge-foundation · settings]** README.md:5 says the repo "will be deleted soon". Is that still true? If it is, adding gates may not be worth the effort. The answer doesn't block this run.

---

## User

Create a docs/research/RepoSetupAlternatives.md file which contains
 - the findings above
 - explanation why each point is important
 - alternatives how to address each point.
 - examples for each point
 - check whether there is an existing skill in this git repo on my ~/.claude folder which does the setup
 - check if there is an external skill available on the internet to set-up a greenfield git repo with deterministic checks (somewhere before commit) for safe development: rules, hooks, linters, validators, checkers, ... to guarantee:
     - maintainability, modularity, high-cohesion, loose-coupling
     - healthy cyclomatic complexity, cognmitive complexity, efferent coupling, afferent coupling, ...

So the goal is that the user can keep on developing additional features and the repository stays healthy without "AI slop" which reduces productivity, causes major structural problems, increases the token-costs for additional feature development unncessarily.

## Assistant

The foundation run is paused at the settings step and can resume later. I'll start the research doc by checking for existing skills locally and online at the same time.

The web search found three candidate skills. In parallel, I'll check the closest local matches and read the three candidates' READMEs.

I have the research. Now I'll write the document.

Written for: you, and anyone who later sets up quality tooling for this repo.

I've created docs/research/RepoSetupAlternatives.md. It covers 15 findings. Each one explains why it matters, compares alternatives with a recommendation marked ⭐, and gives example configuration written for this repo, including a dependency-cruiser config that encodes its real layers.

**Skill search:**
- **Locally** (`~/.claude`, this repo and `codemie-public-skills-main`, 237 skills in total): nothing sets up these gates. The closest are `sonar`, which only runs analysis against a SonarQube server, and `qa-gates`, which runs gates but can't create them.
- **Online:** three candidates, none of which fully meets your goal:
  - **smixs/code-quality-skill** comes closest on enforcement. It installs git and Claude Code hooks and checks complexity, CRAP score (complexity combined with test coverage), coverage on changed lines, duplication and dead code. But it describes itself as advisory, not blocking, and it doesn't measure efferent or afferent coupling.
  - **CyranoB/code-quality-skill** measures efferent and afferent coupling, instability and layer violations, but only reports them; nothing enforces them.
  - **adewale/guardrails-skill** blocks via hooks, but those hooks are judged by an LLM, so they aren't deterministic. It has no metrics.

**My recommendation:** configure the tools directly (ESLint with sonarjs and import-x, dependency-cruiser with a small script that sets a coupling budget per module, knip, jscpd, lefthook, CI, Claude Code hooks), and consider wrapping that setup in a personal skill you can reuse for new repos. Section 6 of the doc gives the order: add the tools, fix the existing hotspots, switch on enforcement, then update the guides.

**Things to check at setup time:**
- **TypeScript 7 and ESLint:** check whether typescript-eslint supports TypeScript 7 yet. If not, ESLint will need its own TypeScript 5 or 6 install.
- **Unconfirmed claims:** a few statements are from memory rather than tested here: ArchUnitTS's cohesion metrics, oxlint's rule coverage, and the ESLint version that introduced bulk suppressions.
- **Hook examples:** the Claude Code hook snippets in F11 are starting points; test them before relying on them.

The knowledge-foundation run is still paused at the settings step. It's waiting for answers to the three questions in my previous message; the recommended answer to question 2 is now backed by this doc.

---

## User

Save this chat under dec/research/SessionToSetUpDeterministicQualityGatesRulesHooksLintersCheckers.md

Exclude the tool calls and the outputs of tool calls.
