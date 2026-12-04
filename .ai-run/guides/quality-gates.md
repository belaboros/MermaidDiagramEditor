# Quality Gates

Run order is fastest-to-slowest.

## Full runs

| Command | Covers | Source |
|---|---|---|
| `npx tsc && npm test` | type-check, unit tests | package.json |
| `npm run e2e` | Playwright end-to-end specs (optional; rebuilds dist/, needs port 4317 and Playwright Chromium) | package.json::e2e |

---

### type-check

**Run**: `npx tsc`
**Side effects**: none (noEmit)
**Pass**: exit 0
**Fail**: non-zero exit with type errors (noUnusedLocals, noUnusedParameters, erasableSyntaxOnly, noFallthroughCasesInSwitch also fail it)
**Notes**: type-checks src/ only; tests/ and e2e/ are not checked

### test

**Run**: `npm test`
**Pass**: exit 0
**Fail**: non-zero exit on a failing test
**Notes**: vitest run over tests/**/*.test.ts in jsdom; passWithNoTests: true makes an empty match pass
