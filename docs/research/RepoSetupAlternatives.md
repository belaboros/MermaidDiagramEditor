# Repository Health Setup: Findings and Alternatives

**Date:** 2026-12-04
**Scope:** `mermaid-diagram-editor` (TypeScript 7, Vite 8, Vitest 5, Playwright, Mermaid 11.17.2)
**Goal:** add deterministic checks, run before code is committed, that keep the repository maintainable, modular, highly cohesive and loosely coupled as features are added. They should stop "AI slop" (sprawling functions, tangled imports, duplication, dead code) from building up. That debt slows people down, causes structural rework, and makes each later AI-assisted change cost more tokens, because the agent has to read more code to change it.

---

## 1. Summary

The code is in reasonable shape today. All 115 unit tests pass, `tsc` is clean, the import graph has no cycles, and the most-depended-on modules are the pure ones. **Nothing protects that state, though.** The repository has no git hooks, no CI, no linter, no formatter, and no complexity, coupling, duplication or dead-code checks. Its only gates (`npx tsc`, `npm test`) run when someone remembers to run them, and they cover `src/` only.

Recommended target, in layers. Each layer catches what the one before it missed:

| Layer | When it runs | Speed budget | What it runs |
|---|---|---|---|
| 0. Agent-time | Claude Code hook after every file edit | < 3 s | ESLint (complexity, typed rules) on the edited file |
| 1. Pre-commit | git `pre-commit` hook | < 10 s | Prettier, ESLint on staged files, `tsc` over the whole project |
| 2. Pre-push | git `pre-push` hook | < 60 s | unit tests + coverage, dependency-cruiser, knip, jscpd |
| 3. CI | every push and PR | minutes | everything above, plus e2e. Cannot be skipped with `--no-verify` |

**Tools:** ESLint + typescript-eslint (`strictTypeChecked`) + eslint-plugin-sonarjs, dependency-cruiser, knip, jscpd, Prettier, lefthook (or husky + lint-staged), Vitest coverage thresholds, a GitHub Actions workflow and Claude Code hooks.

**Skills:** no local skill sets this up (§4). The external skills found (§5) only cover parts of it, and none blocks commits on coupling thresholds. Writing the configuration directly (§3) is more reliable than adopting one of them.

---

## 2. Measured state (2026-12-04)

All measurements ran on a scratch copy of the repo; nothing in the repo was changed.

### 2.1 Tooling inventory

| Check | Status |
|---|---|
| Git hooks (husky, lefthook, `core.hooksPath`, `.git/hooks`) | ❌ none |
| CI (`.github/workflows`, other) | ❌ none |
| Linter (ESLint, Biome, oxlint) | ❌ none; `node_modules/.bin` has only `tsc`, `vite`, `vitest`, `playwright` |
| Formatter | ❌ none |
| Complexity, coupling, duplication, dead-code checks | ❌ none |
| Claude Code hooks (`.claude/settings.json`) | ❌ none; the file only enables a plugin |
| Type-check `npx tsc` | ✅ passes; **`src/` only** (`"include": ["src"]`) |
| Unit tests `npm test` (Vitest, 115 tests) | ✅ pass; `passWithNoTests: true`, no coverage thresholds |
| E2E `npm run e2e` (Playwright) | ✅ present; run by hand only |

### 2.2 Complexity hotspots

Measured with ESLint `complexity` (limit 10), `sonarjs/cognitive-complexity` (limit 15), `max-depth` (3) and `max-lines-per-function` (60):

| Function | Cyclomatic | Cognitive | Other |
|---|---|---|---|
| `translatePath` (src/geometry.ts:79) | 21 | **36** | nesting depth 4 |
| click handler (src/app.ts:139) | 21 | 20 | nesting depth 4 (line 180) |
| `scanBlock` (src/layout.ts:19) | 15 | 28 | |
| `renderView` (src/mermaidAdapter.ts:116) | 17 | 21 | |
| `DiagramView` constructor (src/view.ts:59) | 13 | – | |
| `edgeCurve` (src/geometry.ts:32) | 11 | – | |
| `createApp` (src/app.ts:48) | – | – | **227 lines**: one closure holds open, save, pan and zoom |

### 2.3 Coupling

Efferent coupling (Ce) is the number of internal modules a module imports. Afferent coupling (Ca) is the number of internal modules that import it. Instability is I = Ce / (Ca + Ce).

| Module | Ce | Ca | I | Comment |
|---|---|---|---|---|
| app | 9 | 1 | 0.90 | the module that wires everything together, so a high Ce is expected; the main hotspot |
| main | 6 | 0 | 1.00 | entry point; imports low-level modules only to expose the `window.__mde` test hook |
| view | 4 | 2 | 0.67 | |
| validate, mermaidAdapter, fileOpen, fileSave | 2 | 1–3 | | |
| model | 0 | 4 | 0.00 | stable core ✅ |
| geometry | 1 | 4 | 0.20 | stable core ✅ |
| headers, decode, fsa, mermaidSelectors | 0 | 2–3 | 0.00 | leaves ✅ |

There are no cycles. Dependencies point the right way: the DOM-free modules (`model`, `geometry`, `viewport`, `positions`, `layout`, `headers`, `decode`, `validate`, `fsa`) import only from each other.

### 2.4 Modern TypeScript practice

- `typescript-eslint` `strictTypeChecked` reports about 55 issues in `src/`, mainly:
  - template strings that interpolate values that aren't strings (11)
  - confusing `void` expressions (11)
  - unsafe `any` flowing into calls (8)
  - unnecessary conditions (5)
  - non-null assertions (2)
  - deprecated APIs (2)
- Adding `noUncheckedIndexedAccess`, `noImplicitOverride` and `noPropertyAccessFromIndexSignature` adds 15 type errors.
- **Tests and e2e specs are never type-checked.** Including them gives 25 errors. 21 are missing `@types/node`; 4 are real mismatches, for example `e2e/view.spec.ts:19`, where a fake `OpenedDiagram` lacks `onDisk`, `bom` and `utf8`.

---

## 3. Findings: why each matters, alternatives, examples

Each finding below follows the same structure: **Finding**, **Why it matters**, **Alternatives** and **Example**. Recommended options are marked ⭐.

### F1. No git hooks: nothing runs before a commit

**Why it matters.** Every other check in this document only helps if it runs *before* the code lands. Without hooks, quality depends on the developer or the agent remembering to run the gates. AI agents in particular declare "done" without running everything. A hook turns a convention into a mechanism.

**Alternatives**

| Option | Pros | Cons |
|---|---|---|
| ⭐ **lefthook** | one YAML file; runs commands in parallel; staged-file globs built in; no Node runtime needed for the hook itself | an extra binary dependency (installed via npm) |
| husky + lint-staged | the most common choice in JS projects; well documented | two tools; hooks run one after another |
| simple-git-hooks + lint-staged | very small | fewer features |
| pre-commit (Python framework) | works across many languages; large hook catalogue | needs Python; less natural in a Node repo |
| Plain `core.hooksPath` + shell scripts | no dependencies | you maintain the staged-file handling yourself |

**Limitation of every option.** `git commit --no-verify` skips git hooks. CI (F2) closes that hole for humans, and a Claude Code `PreToolUse` hook (F11) can refuse `--no-verify` for the agent.

**Example (`lefthook.yml`)**

```yaml
pre-commit:
  parallel: true
  commands:
    format:
      glob: "*.{ts,json,md,yml}"
      run: npx prettier --check {staged_files}
    lint:
      glob: "*.ts"
      run: npx eslint --max-warnings=0 {staged_files}
    types:
      run: npx tsc -p tsconfig.json && npx tsc -p tsconfig.test.json

pre-push:
  parallel: true
  commands:
    test:   { run: npx vitest run --coverage }
    arch:   { run: npx depcruise src --config .dependency-cruiser.cjs }
    dead:   { run: npx knip }
    dupes:  { run: npx jscpd src }
```

Add `"prepare": "lefthook install"` to the `package.json` scripts, so `npm install` installs the hooks.

---

### F2. No CI: no check that cannot be bypassed

**Why it matters.** Local hooks can be skipped, fail to install, or differ between machines. CI is the only place where "this branch is healthy" is checked the same way every time, and the only place a PR can be *blocked* from merging (through branch protection). It also runs the slow e2e suite that is too heavy for a hook.

**Alternatives**

| Option | Notes |
|---|---|
| ⭐ GitHub Actions | the remote is already GitHub; add branch protection on `main` that requires the workflow to pass |
| SonarCloud / SonarQube on top | adds dashboards, maintainability ratings and "new code" quality gates; needs a server or account (the local `sonar` skill, §4, can drive it) |
| Qlty (formerly Code Climate) / CodeScene | hosted maintainability and code-health scoring with PR comments; Qlty CLI can also run locally; CodeScene is commercial |

**Example (`.github/workflows/ci.yml`)**

```yaml
name: ci
on: [push, pull_request]
jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - run: npm run check        # format + lint + types + arch + dead + dupes + test:coverage
      - run: npx playwright install --with-deps chromium
      - run: npm run e2e
```

Pin the Node version with `.nvmrc` or `engines` in package.json, so local and CI runs match.

---

### F3. No linter: modern TypeScript practice is not enforced

**Why it matters.** `tsc` checks types, not *practice*. Generated code often contains:

- unsafe `any` flowing through calls
- floating promises (`no-floating-promises`), which matter here because the toolbar uses async click handlers
- `!` non-null assertions that hide real nulls
- deprecated APIs
- template strings that turn objects into `[object Object]`

Each one is a latent bug, and each makes the next change harder to reason about. A linter that uses type information catches these mechanically, without relying on review.

**Alternatives**

| Option | Pros | Cons |
|---|---|---|
| ⭐ **ESLint + typescript-eslint `strictTypeChecked` + `stylisticTypeChecked`** | the deepest TypeScript rule set; type-aware; hosts complexity and sonarjs rules (F5) | slowest; see the TypeScript 7 caveat below |
| Biome | very fast; lint and format in one tool | far fewer type-aware rules; **no cyclomatic complexity rule**; no sonarjs equivalent |
| oxlint | very fast; can run *before* ESLint to take over cheap rules | type-aware support is limited; check its rule coverage at setup time |
| Add-ons | `eslint-plugin-unicorn` (modern JS idioms), `eslint-plugin-import-x` (import hygiene, `no-cycle`, `max-dependencies`), `eslint-plugin-promise` | more configuration |

**TypeScript 7 caveat.** The repo pins `typescript ~7.0.2`, the native (Go) compiler. Type-aware typescript-eslint rules need the classic TypeScript JavaScript API. For the measurements in §2, ESLint ran with a separate TypeScript 5 install, and that worked. When setting this up, check typescript-eslint's supported TypeScript range. If 7 is not supported yet, keep a TypeScript 5.x or 6.x devDependency that only the linter uses, and keep TypeScript 7 for `tsc` and the build.

**Example (`eslint.config.js`, the TypeScript part)**

```js
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'test-results', 'playwright-report'] },
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },
);
```

---

### F4. No formatter

**Why it matters.** Formatting noise in diffs hides real changes from reviewers and from AI reviewers, and it costs tokens on every diff an agent reads. Different agents and humans format differently, which causes churn. A formatter removes the whole topic.

**Alternatives:** ⭐ **Prettier**, the de facto standard, run with `--check` in hooks and CI. **Biome formatter** is faster and works well when only formatting is wanted (ESLint still lints). **dprint** is fast and pluggable.

**Example**

`.prettierrc.json`:

```json
{ "singleQuote": true, "printWidth": 110 }
```

In ESLint, add `eslint-config-prettier` last, so lint and formatting rules never conflict.

---

### F5. No complexity limits (cyclomatic, cognitive, size)

**Why it matters.**

- **Cyclomatic complexity** counts independent paths through a function, so it sets how many tests the function needs and how many places a bug can hide.
- **Cognitive complexity** (SonarSource) measures how hard a function is to *read*. It penalises nesting and breaks in linear flow. It predicts the effort, for humans and for an LLM's context, of understanding a function before changing it.

AI agents tend to keep adding `if` branches to an existing function instead of extracting a new one. `translatePath` (cognitive 36) and `scanBlock` (28) show that pattern. A hard limit forces decomposition while the code is being written, when it is cheap.

**Thresholds.** These are common defaults; tighten them later.

| Metric | Limit | Rule |
|---|---|---|
| Cyclomatic per function | 10 | ESLint core `complexity` |
| Cognitive per function | 15 | `sonarjs/cognitive-complexity` |
| Nesting depth | 3 | `max-depth` |
| Parameters | 4 | `max-params` (prefer an options object) |
| Lines per function | 60 | `max-lines-per-function` (skip blank lines and comments) |
| Lines per file | 300 | `max-lines` (a cohesion proxy: a large file usually holds more than one responsibility) |
| Nested callbacks | 3 | `max-nested-callbacks` |

**Alternatives**

| Option | Notes |
|---|---|
| ⭐ ESLint core rules + **eslint-plugin-sonarjs** | runs in the same pass as F3; sonarjs also adds `no-identical-functions`, `no-collapsible-if`, `no-small-switch` and more |
| lizard | runs outside ESLint and works across languages (cyclomatic only); used by the smixs skill (§5) |
| SonarQube / SonarCloud | the same cognitive metric, plus "new code" quality gates; needs a server |
| CodeScene / Qlty | hosted "code health" scores combining complexity, nesting, size and duplication |

**Example**

```js
import sonarjs from 'eslint-plugin-sonarjs';
// …
sonarjs.configs.recommended,
{
  rules: {
    complexity: ['error', 10],
    'sonarjs/cognitive-complexity': ['error', 15],
    'max-depth': ['error', 3],
    'max-params': ['error', 4],
    'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
    'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
    'max-nested-callbacks': ['error', 3],
  },
},
```

---

### F6. No coupling or module-boundary checks (efferent, afferent, instability, cycles, layers)

**Why it matters.**

- **Efferent coupling (Ce)**, the modules this module imports: a module with a high Ce breaks whenever any of its dependencies changes, and it is hard to test alone.
- **Afferent coupling (Ca)**, the modules that import this one: a module with a high Ca is risky to change, so it must be *stable* (few dependencies, well tested).
- **Instability I = Ce / (Ca + Ce):** the Stable Dependencies Principle says dependencies should point toward stability (lower I). The current graph follows it (§2.3). Nothing keeps it that way.
- **Cycles** make modules impossible to understand, test or extract separately.
- **Layer violations**, for example a pure module importing the DOM or Mermaid, destroy testability and are the most common structural drift in AI-written code. The agent takes the shortest import path that compiles.

Unlike complexity, coupling decays silently. Each bad import looks harmless in its own diff.

**Alternatives**

| Option | Cycles | Layer rules | Ce limit | Ca / I metrics | Notes |
|---|---|---|---|---|---|
| ⭐ **dependency-cruiser** | ✅ | ✅ (forbidden / allowed rules with path regexes) | via a small script over `--output-type json` | ✅ `--metrics` report | the most expressive; can also draw graphs |
| eslint-plugin-import-x | ✅ `no-cycle` | partly (`no-restricted-paths`) | ✅ **`max-dependencies`** | ❌ | runs inside ESLint, so the agent gets it on every edit |
| eslint-plugin-boundaries | – | ✅ element types and allowed edges | ❌ | ❌ | readable layer rules inside ESLint |
| ArchUnitTS | ✅ | ✅ written as Vitest tests | – | coupling and cohesion (LCOM) metrics (check the current feature set) | architecture rules as unit tests |
| madge | ✅ | ❌ | ❌ | ❌ | cycles and graphs only |
| Nx / Turborepo module boundaries | ✅ | ✅ | – | – | only worth it in a monorepo |

**Recommended combination.** Put `import-x/no-cycle` and `import-x/max-dependencies` in ESLint, so feedback is immediate. Use dependency-cruiser in pre-push and CI for layer rules and the metrics report. A short script fails when any module's Ca or Ce goes over budget.

**Example (`.dependency-cruiser.cjs`, using this repo's real layers)**

```js
const PURE = '^src/(model|geometry|viewport|positions|layout|headers|decode|validate|fsa)\\.ts$';
const IMPURE = '^src/(app|view|mermaidAdapter|mermaidSelectors|fileOpen|fileSave|main)\\.ts$';

module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    { name: 'no-orphans', severity: 'error', from: { orphan: true, pathNot: '\\.d\\.ts$' }, to: {} },
    { name: 'pure-stays-pure', severity: 'error',
      comment: 'DOM-free modules must not import adapters, views or the app',
      from: { path: PURE }, to: { path: IMPURE } },
    { name: 'pure-no-mermaid', severity: 'error',
      from: { path: PURE }, to: { path: '^node_modules/mermaid' } },
    { name: 'only-main-imports-app', severity: 'error',
      from: { pathNot: '^src/main\\.ts$' }, to: { path: '^src/app\\.ts$' } },
  ],
  options: { tsConfig: { fileName: 'tsconfig.json' }, doNotFollow: { path: 'node_modules' } },
};
```

**Example (`scripts/coupling-budget.mjs`, enforcing Ce and Ca limits)**

```js
// node scripts/coupling-budget.mjs  → exit 1 when a module exceeds its budget
import { execFileSync } from 'node:child_process';
const MAX_CE = 6, MAX_CE_ALLOW = { 'src/app.ts': 10, 'src/main.ts': 8 }, MAX_CA = 8;
const { modules } = JSON.parse(execFileSync('npx', ['depcruise', 'src', '-T', 'json'], { encoding: 'utf8' }));
const local = modules.filter(m => m.source.startsWith('src/'));
const ca = Object.fromEntries(local.map(m => [m.source, 0]));
for (const m of local) for (const d of m.dependencies) if (d.resolved in ca) ca[d.resolved]++;
const bad = local.flatMap(m => {
  const ce = m.dependencies.filter(d => d.resolved.startsWith('src/')).length;
  const out = [];
  if (ce > (MAX_CE_ALLOW[m.source] ?? MAX_CE)) out.push(`${m.source}: Ce=${ce}`);
  if (ca[m.source] > MAX_CA) out.push(`${m.source}: Ca=${ca[m.source]}`);
  return out;
});
if (bad.length) { console.error('Coupling budget exceeded:\n' + bad.join('\n')); process.exit(1); }
```

**Example (ESLint)**

```js
'import-x/no-cycle': 'error',
'import-x/max-dependencies': ['error', { max: 8, ignoreTypeImports: true }],
```

---

### F7. Cohesion has no direct check

**Why it matters.** High cohesion (a module does one thing) is what keeps a change local. Low cohesion shows up as large "god" modules and closures, like `createApp` at 227 lines, and as files whose exports serve unrelated callers. AI agents add features to whichever file is already open, which steadily lowers cohesion.

**Alternatives.** No mainstream JS/TS tool measures cohesion (LCOM) as a gate. Use proxies:

| Proxy | Tool |
|---|---|
| File size and function size | `max-lines`, `max-lines-per-function` (F5) |
| Number of exports per module | a dependency-cruiser JSON script, or ArchUnitTS metrics |
| Exports used by only one caller from another module (move them) | knip (F9) shows unused ones; the rest needs review |
| Class cohesion (LCOM) | ArchUnitTS metrics; SonarQube |
| Rule of thumb, made explicit | the architecture guide (`.ai-run/guides/architecture/architecture.md`) states each module's single responsibility, so agents and reviewers can check against it |

**Example.** A rule in the architecture guide: *"`app.ts` only wires modules together. New behaviour goes into a new module that `app.ts` calls."* Back it with `max-lines` and with the `only-main-imports-app` rule above.

---

### F8. No duplication detection

**Why it matters.** Copy-paste is the cheapest way for an agent to make a test pass. Each copy must later be fixed separately, so bugs survive in the copies, and future agents read every copy, which costs tokens.

**Alternatives:** ⭐ **jscpd** (token-based, many languages, threshold as a percentage). `sonarjs/no-identical-functions` catches function-level duplicates inside ESLint. SonarQube and Qlty also report duplication.

**Example (`.jscpd.json`)**

```json
{ "threshold": 3, "minTokens": 50, "path": ["src"], "reporters": ["console"], "ignore": ["**/*.test.ts"] }
```

---

### F9. No dead-code or unused-export detection

**Why it matters.** Agents leave behind unused helpers, exports and dependencies after refactors. Dead code misleads the next reader, human or LLM, about what the system does, and it inflates every context window.

**Alternatives:** ⭐ **knip**: unused files, exports, types and dependencies, with Vite, Vitest and Playwright plugins. `ts-prune` is unmaintained, so prefer knip. `noUnusedLocals` and `noUnusedParameters` (already on) only cover locals.

**Example (`knip.json`)**

```json
{ "entry": ["src/main.ts"], "project": ["src/**/*.ts"], "ignoreDependencies": [] }
```

Note: `main.ts` exposes modules through `window.__mde` for e2e tests. knip sees that as usage, which is correct.

---

### F10. Tests and e2e specs are not type-checked; stricter compiler flags are off

**Why it matters.** Test code that doesn't type-check can drift from the real types and still pass, for example a fake `OpenedDiagram` missing three fields (`e2e/view.spec.ts:19`). Such tests verify something that no longer exists. Extra flags catch real bugs: `noUncheckedIndexedAccess` makes `arr[i]` possibly `undefined`.

**Alternatives.** Use a second `tsconfig.test.json`, or one `tsconfig` with project references (`tsc -b`). Turn on the extra flags gradually: `noUncheckedIndexedAccess` first (15 errors today), then `exactOptionalPropertyTypes`.

**Example (`tsconfig.test.json`)**

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "types": ["vite/client", "node"] },
  "include": ["tests", "e2e", "*.config.ts"]
}
```

Then run `npm i -D @types/node` and add `"typecheck": "tsc -p tsconfig.json && tsc -p tsconfig.test.json"` to the scripts.

In `tsconfig.json`, add:

```json
"strict": true,
"noUncheckedIndexedAccess": true,
"noImplicitOverride": true,
"noPropertyAccessFromIndexSignature": true
```

Under TypeScript 7, `strict` is already on by default; writing it explicitly documents the choice and protects against a downgrade.

---

### F11. No agent-time (Claude Code) hooks

**Why it matters.** Most of the code in this repo is written by an agent. Git hooks only fire at commit time, after the agent has written perhaps hundreds of lines on top of a bad structure. Claude Code hooks give feedback **while the code is written**. A `PostToolUse` hook that exits with code 2 sends its stderr back to Claude, which then fixes the problem in the same turn. That is the cheapest point to correct AI slop, in tokens and in rework.

**Alternatives**

| Hook | Purpose |
|---|---|
| ⭐ `PostToolUse` on `Edit\|Write` | run ESLint (with complexity and coupling rules) on the edited `.ts` file |
| ⭐ `PreToolUse` on `Bash` matching `git commit` | refuse `--no-verify`; optionally run the pre-commit gates |
| `Stop` | run `tsc` and the unit tests before the agent declares the work done |
| Project rules in `AGENTS.md` and guides | the soft layer: tells the agent the limits *before* it writes code; already present in this repo |

**Example (`.claude/settings.json`)**

```json
{
  "hooks": {
    "PostToolUse": [{
      "matcher": "Edit|Write|MultiEdit",
      "hooks": [{ "type": "command",
        "command": "f=$(jq -r '.tool_input.file_path'); case \"$f\" in *.ts) npx eslint --max-warnings=0 \"$f\" 1>&2 || exit 2;; esac" }]
    }],
    "PreToolUse": [{
      "matcher": "Bash",
      "hooks": [{ "type": "command",
        "command": "jq -r '.tool_input.command' | grep -qE 'git commit.*(--no-verify|-n( |$))' && { echo 'Do not bypass git hooks' 1>&2; exit 2; } || exit 0" }]
    }],
    "Stop": [{
      "hooks": [{ "type": "command", "command": "npm run -s typecheck 1>&2 && npm test -s 1>&2 || exit 2" }]
    }]
  }
}
```

---

### F12. Test health: `passWithNoTests` and no coverage thresholds

**Why it matters.** `passWithNoTests: true` makes a broken test glob pass silently. Without coverage thresholds, an agent can add untested code paths, or delete tests, and every gate stays green. Coverage on *changed* lines matters more than the overall number.

**Alternatives**

- ⭐ Vitest coverage with `@vitest/coverage-v8` and global thresholds.
- Diff coverage (e.g. `diff-cover` in CI, or the smixs skill's changed-line coverage, §5).
- CRAP score, which combines complexity and coverage (smixs skill).
- Mutation testing with Stryker, for the pure modules only. It is slow, so run it nightly or by hand.

**Example (`vite.config.ts`)**

```ts
test: {
  environment: 'jsdom',
  include: ['tests/**/*.test.ts'],
  coverage: {
    provider: 'v8',
    include: ['src/**/*.ts'],
    exclude: ['src/main.ts'],
    thresholds: { lines: 80, branches: 75, functions: 80, statements: 80 },
  },
},
```

Also remove `passWithNoTests: true`.

---

### F13. Turning the checks on with existing debt

**Why it matters.** Six functions already break the complexity limits (§2.2), and the strict rule set reports about 55 issues. If every check is switched on as `error` at once, every commit is blocked. People then add `--no-verify` or `eslint-disable` comments everywhere, which defeats the purpose.

**Alternatives**

| Strategy | How |
|---|---|
| ⭐ Fix first, then enforce | the codebase is small (about 1,400 lines in `src/`): refactor the six hotspots and the ~55 lint issues in one focused change, then turn every rule on as `error` |
| Baseline / ratchet | ESLint bulk suppressions (`eslint --suppress-all`, available since ESLint 9.24) record existing violations; only *new* ones fail; the suppression count may only go down |
| Per-file overrides | add `// eslint-disable-next-line complexity -- TODO(debt): …` only on the six known functions, and list them as debt in the architecture guide |
| Warn first | `warn` with `--max-warnings=<current count>`, then lower the number |

For a greenfield repository, start strict from the first commit; the baseline is empty.

---

### F14. Supply chain and secrets (safe development)

**Why it matters.** Agents add dependencies freely and can paste tokens into code. Neither problem is structural, but both are part of "safe to commit".

**Alternatives**

- **gitleaks** in pre-commit (secrets).
- `npm audit --audit-level=high` or **osv-scanner** in CI (vulnerable dependencies).
- **Renovate** or **Dependabot** (keep dependencies current; this repo pins Mermaid exactly on purpose, so configure Renovate to group Mermaid updates and run the spike spec on them).
- `license-checker` (licences).

**Example (lefthook)**

```yaml
pre-commit:
  commands:
    secrets: { run: gitleaks protect --staged --redact }
```

---

### F15. The project rules do not mention the new gates yet

**Why it matters.** Deterministic gates catch violations. Rules in `AGENTS.md` and `.ai-run/guides/` *prevent* them, because the agent reads the limits before it writes code. Both are needed: rules alone are not deterministic, and gates alone make the agent rewrite after the fact.

**Alternatives.** After the tools exist:

- update `.ai-run/guides/quality-gates.md` with each new gate's Run, Pass and Fail
- add the layer rule to `.ai-run/guides/architecture/architecture.md`; the 2026-12-04 foundation audit proposed exactly this (rule "architecture-e1")
- run the knowledge harvester, so the guides match the configuration

**Example (Critical Rules row in `AGENTS.md`)**

| Rule | Trigger | Action |
|---|---|---|
| Keep functions under complexity 10 and cognitive 15; pure modules never import app, view or Mermaid modules | writing or changing code in `src/` | split the function or move the import; run `npm run check` |

---

## 4. Existing skills checked locally

Searched: every `SKILL.md` under `~/.claude/skills`, `~/.claude/plugins` (marketplaces and cache, 237 files in total with the other locations), this repo's `.claude/`, and `codemie-public-skills-main`. Search terms: eslint, husky, lefthook, pre-commit, dependency-cruiser, cyclomatic, cognitive complexity, coupling, lint-staged, sonar.

**Result: no local skill sets up lint, complexity and coupling gates with hooks.** The closest matches:

| Skill | Location | What it does | Fit |
|---|---|---|---|
| `sonar` | codemie-public-skills-main `skills/development/sonar` | runs a local SonarQube scan and reports the quality gate, including cognitive complexity | analysis only; needs a Sonar server; sets nothing up |
| `qa-gates` | sdlc-factory | *runs* the gates documented in `.ai-run/guides/quality-gates.md` | runs gates that already exist; useful *after* setup |
| `knowledge-auditor`, `knowledge-foundation`, `knowledge-harvester` | sdlc-factory | audit the repo and write the guides, including gate documentation | documentation only; explicitly install no tooling |
| `claude-setup-audit` | codemie-public-skills-main `skills/development` | grades the Claude Code setup (skills, hooks, CLAUDE.md) | audits the agent setup, not code health |
| `claude-automation-recommender` | `claude-plugins-official/claude-code-setup` | recommends Claude Code hooks, skills and MCP servers | read-only recommendations |
| `bb-git-workflow:*` | `bb-claude-plugins` | commit, merge and push workflows | mention hooks, but configure none |
| `superpowers:verification-before-completion` | superpowers | process discipline: run the checks before claiming done | not deterministic |

---

## 5. External skills found (web search, 2026-12-04)

| Skill | What it sets up | Metrics | Blocks commits? | Coupling (Ca/Ce) or layers | Notes |
|---|---|---|---|---|---|
| **smixs/code-quality-skill** ([GitHub](https://github.com/smixs/code-quality-skill)) | Claude Code plugin hooks (Stop, UserPromptSubmit, PreToolUse); git hooks via `install-hooks` (`core.hooksPath`); adapters for Codex and others | cyclomatic 10 (lizard), CRAP 30, 80% diff coverage, new cycles, dead code (knip), clones (jscpd), secrets (gitleaks), dependencies (osv-scanner), test tampering | **advisory** by its own description; `check` exits 1 for scripts or CI to act on | cycles only; credits dependency-cruiser but describes no layer or Ca/Ce rules | MIT; needs Bun; 12 languages; baseline plus changed-line gating; the closest match to the goal |
| **CyranoB/code-quality-skill** ([GitHub](https://github.com/CyranoB/code-quality-skill)) | a skill only; a "Linter Setup" workflow can write linter config | cyclomatic 10, cognitive 15 (eslint-plugin-sonarjs), cycles (madge), **Ca, Ce, instability**, layer violations, oversized files, dead code (knip) | **report only**; its pre-commit check returns PASS or FAIL, but no hook enforces it | ✅ reports them, but with no thresholds or enforcement | MIT; TS and Python; the best *analysis* of coupling |
| **adewale/guardrails-skill** ([GitHub](https://github.com/adewale/guardrails-skill)) | Claude Code hooks: SessionStart, Stop, PreToolUse commit gate, config protection | none quantitative; runs the project's own `script/test` | yes, but through *prompt* hooks evaluated by an LLM, so not deterministic | ❌ | MIT; useful pattern: protect lint configs from being edited by the agent |

Other results were generic `.pre-commit-config.yaml` templates and blog guides on [pre-commit with Claude Code](https://thepromptshelf.dev/blog/claude-code-pre-commit-hooks-guide/) and [Claude Code hooks](https://www.ayautomate.com/blog/best-claude-code-hooks). None of them adds complexity or coupling rules.

**Conclusion.** No external skill delivers *deterministic, blocking* enforcement of cyclomatic and cognitive complexity **and** efferent and afferent coupling **and** layer rules for a TypeScript repo. smixs comes closest on the enforcement plumbing; CyranoB is the closest on coupling metrics. Options:

1. ⭐ **Configure the tools directly** (§3: ESLint + sonarjs + import-x, dependency-cruiser + coupling-budget script, knip, jscpd, lefthook, CI, Claude Code hooks). Everything is deterministic and in the repo; there is no dependency on a third-party skill. It takes about a day of work, including fixing the existing hotspots.
2. Use CyranoB's skill **as an on-demand architecture audit** (for example before a release) on top of option 1.
3. Use the smixs plugin for changed-line, CRAP and test-tampering checks, if those metrics are wanted, after checking that its advisory mode can be made blocking in this setup.
4. Write a reusable personal skill (for example `bb-repo-guardrails`) that applies the §3 configuration to any new TypeScript repository. That gives a repeatable greenfield setup.

---

## 6. Suggested implementation order

1. **Tooling, warnings only:** ESLint (F3, F5, F6 rules), Prettier, `tsconfig.test.json` with `@types/node`, knip, jscpd, dependency-cruiser and the coupling script. Add `npm run check` to chain them.
   Verify: `npm run check` runs and lists the known violations.
2. **Fix the debt:** refactor the six hotspots and `createApp`, and fix the ~55 strict-lint issues and the 4 real test type errors.
   Verify: `npm run check` exits 0 with every rule at `error`.
3. **Enforce:** lefthook (pre-commit and pre-push), Claude Code hooks, CI with branch protection on `main`, Vitest coverage thresholds, and `passWithNoTests` removed.
   Verify: a deliberately complex function or a forbidden import is rejected at edit time, at commit and in CI.
4. **Document:** update `quality-gates.md` and `architecture.md`, add the AGENTS.md rule, and run the knowledge harvester.

---

## Sources

- [smixs/code-quality-skill](https://github.com/smixs/code-quality-skill)
- [CyranoB/code-quality-skill](https://github.com/CyranoB/code-quality-skill)
- [adewale/guardrails-skill](https://github.com/adewale/guardrails-skill)
- [Claude Code + Pre-Commit Hooks guide](https://thepromptshelf.dev/blog/claude-code-pre-commit-hooks-guide/)
- [Claude Code Hooks: 12 Best Picks](https://www.ayautomate.com/blog/best-claude-code-hooks)
- [williamzujkowski/standards coding-standards skill](https://github.com/williamzujkowski/standards/blob/master/skills/coding-standards/SKILL.md)
