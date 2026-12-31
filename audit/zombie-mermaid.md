# File organization audit: zombie-mermaid

Read-only audit of `zombie-mermaid`, branch `claude/pr-visual-verification`, 2026-12-28. No tests, builds or installs were run. One file (an eval `case.yaml`) was already modified in the working tree.

## Context
- Fork of `lukilabs/beautiful-mermaid`. `upstream/main` (tip 2026-05-06, local ref, not fetched) is an ancestor of HEAD; `git rev-list --count upstream/main..HEAD` = 6427, reverse = 0. Upstream has 238 files in a flat `src/`; the fork uses `packages/*`. Upstream does not dictate the current layout.
- 4679 tracked files (`git ls-files | wc -l`). Fixtures and baselines: about 2800 (paths containing `__screenshots__`, `snapshots__`, `testdata`). Generated, vendored or asset paths (`generated/`, `etc/api`, `third_party`, `public`): about 135. `.gitignore`d `dist/`, `coverage/` etc. excluded.
- Declared conventions: `docs/decisions/monorepo-test-layout-627.md` (test placement), CONTRIBUTING.md, `docs/testing-conventions.md`, CLAUDE.md, `docs/agents/domain.md`. No written file-naming rule found (`git grep -niE 'kebab|file nam|naming convention'` over docs); `.oxlintrc.json` has no filename or boundary rule.

Scripts `a.py`, `b.py`, `c.py` referenced below were temporary and are not included.

## Findings, ranked by impact

### 1. Location decides whether a test or script is type-checked, and much is not
- `package.json` `typecheck` and `scripts/verify.sh:37` run only `tsconfig.json`, `demo/`, `editor/`. Root `include` is `src/**/*` and `packages/*/src/**/*`.
- Not covered by those projects: `__tests__/`, `scripts/`, `packages/ascii-layout/__tests__`, `packages/elk-layout/__tests__`. `__tests__/tsconfig.json` and `scripts/tsconfig.json` say they exist only for Vite path mapping and are "Not part of `pnpm run typecheck`". (Files imported by an included file would still be checked; `demo`/`editor` includes were not traced.)
- The decision doc (#627, sub-decision 5, status "implemented") says to fold `__tests__` into the typecheck include. That is not what the config does.
- Command: `grep -nE '"(verify|typecheck)"' package.json; cat __tests__/tsconfig.json; grep -n tsc scripts/verify.sh`

### 2. Test placement: three homes, partly against the declared rule
`git ls-files | grep -E '\.(test|spec)\.tsx?$'`, grouped:

| Location | Test files |
|---|---|
| `packages/ascii-renderer/src/__tests__` | 239 |
| `__tests__/` | 206 |
| `src/__tests__/` | 139 |
| `packages/svg-renderer/src/__tests__` | 106 |
| other packages (`src/__tests__`) | 54 |
| `ascii-layout`, `elk-layout` (`<pkg>/__tests__`, no `src/`) | 5 |

- The doc requires `<package>/src/__tests__/`; `ascii-layout` and `elk-layout` use `<package>/__tests__/`.
- The doc puts cross-package tests in top-level `__tests__/`. `src/__tests__/` has 95 test files importing from more than one area (`c.py`), so there are two cross-package homes.
- 5 files in `src/__tests__/` import a single package (candidates to move): three `ascii-*-{1230,1743-1689,1285}`, `init-exponent-2922`, `workspace-package-boundaries` (the last may belong where it is). Import-based heuristic only.
- `config/vitest.config.ts:30` still includes `editor/__tests__/**`, and lines 53-55 cite `editor/__tests__/support/harness.ts`; `git ls-files editor` shows no tests there.

### 3. Filenames do not lead from source to test, or identify a file alone
- Only 121 of 749 test files have a stem equal to some source file's stem; 312 carry an issue number in the name (`b.py`).
- 25 code basenames are shared by 150 of 1356 code files: `types.ts` x25, `parser.ts` x22, `layout.ts` x21, `renderer.ts` x21, `index.ts` x11 (`a.py`). Mostly the per-diagram-type `packages/*/src/<type>/` pattern, which is consistent; a path is needed to name a file.
- Same name in two places with different jobs or versions: `multiline-utils.ts` (core 340 lines, ascii-renderer 82), `edge-bundling.ts` (ascii 505, svg 468), `limits.ts` (core, mcp), and `ascii-topology.ts`, `size-report.ts`, `mention-watch.ts`, `determinism-manifest.ts` as `scripts/x.ts` + `scripts/lib/x.ts` pairs. Contents were not compared for duplication.
- `class-label-classifier-2283.test.ts` exists in 3 packages.

### 4. Large source files
- 96 of the code files exceed 500 lines, 26 exceed 1000, 67 non-test ones exceed 500 (`a.py`, `public/` and `third_party/` excluded).
- Largest authored: `samples/samples-data.ts` 4362 (data), `ascii-renderer/src/edge-routing.ts` 3566, `grid.ts` 3386, `class-diagram.ts` 3153, `port-offsets.ts` 2357, `er-diagram.ts` 2272, `draw-arrows.ts` 2150, `sequence.ts` 1995, `svg-renderer/src/renderer.ts` 1991, `demo/components/index-page.tsx` 1902.

### 5. Flat directories
Direct files (`a.py`): `ascii-renderer/src/__tests__` 240, `__tests__` 151, `src/__tests__` 141, `scripts` 114, `svg-renderer/src/__tests__` 106, `demo/components` 81, `scripts/lib` 65. `ascii-renderer/src` has 55 source files flat plus `shapes/`, while `svg-renderer` and `mermaid-parser` split by diagram type, so "where is the ER code" has a different answer per package. Snapshot dirs with 382 to 764 files are generated and fine.

### 6. Imports that bypass package entry points
146 relative import edges reach into another package's files (31 non-test, 115 test), mostly `src/__tests__` and `__tests__` into `ascii-renderer`, and `scripts` into `svg-renderer` (`b.py`; regex-based). The barrels themselves are heavily used entry points (`core` 284 importers, `mermaid-parser` 237, `ascii-renderer` 291, `svg-renderer` 131) and are not a finding. `editor/js/index.ts` has no importers by this method; it is likely an app entry point, not a barrel.

### 7. Small strays and drift
- `pr2475.md` at root is a committed PR body (added in commit 75d827646), referenced nowhere (`git grep -l pr2475`).
- `packages/cli` has no `src/` (the CLI lives in `src/cli/`); `packages/site` has no `package.json`, unlike its siblings.
- `testdata/{ascii,unicode}` uses snake_case (390 files) while the rest of the repo is kebab-case; names came from upstream-era goldens. 183 names appear in both dirs by design (16 byte-identical).
- Every other authored code directory is kebab/lower: no camelCase, PascalCase or snake_case code filenames (`a.py`).
- `CONTEXT.md` is named by CLAUDE.md but absent; `docs/agents/domain.md` says to proceed silently, so this is intended.

### Checked, not problems
- `public/*-screenshots/`: each is referenced (8 by one blog post each, `fork-fixes` by 12 files).
- `plugins/claude/skills/.../SKILL.md` is generated from `skills/` and checked (`scripts/sync-plugin-skill.ts`); `.claude/skills` entries include symlinks (`git ls-files -s | grep ^120000`). A naive duplicate check would flag both wrongly.
- `__screenshots__` PNGs (24.8 MB on disk) are marked binary in `.gitattributes`.

## Manifest fit: `{dirGlob: {allow: [childDirs], files: case, why}}`

Expressible:
- `packages/*/src/**`, `src/**`, `scripts/**`, `demo/**`: files kebab-case.
- `packages/*`: allow `[src]` (would flag `ascii-layout/__tests__`, `elk-layout/__tests__`).
- `packages/{svg-renderer,mermaid-parser}/src`: allow the diagram-type dirs, `__tests__`, `generated`, `layout-engine`.
- `**/testdata/{ascii,unicode}`: snake_case override.
- `docs/decisions`: kebab with `README.md`, only if exceptions are possible.

Not expressible:
1. **Files allowed in a directory** (root stray `pr2475.md`); `allow` covers child dirs only, and `files` is only a case. Needs a file allowlist or glob.
2. **Per-pattern and exception rules**: `README.md`/`CHANGELOG.md` UPPER, `*.visual.test.ts` suffixes, snapshot dirs named `foo.test.ts`. One `case` per dir is too coarse; overlapping globs need a defined precedence.
3. **Test placement relative to subject** (finding 2): depends on file contents (imports).
4. **Cross-file consistency with tool config** (findings 1 and 2): tsconfig/vitest includes must cover what exists; dead globs.
5. **Import boundaries** (finding 6).
6. **Size and fan-out limits** (findings 4, 5): needs `maxLines`, `maxFiles`.
7. **Name quality** (finding 3): uniqueness, source/test stem pairing, issue-number suffixes.
8. **Required siblings** (every package has `package.json`; `.txt` in both `ascii/` and `unicode/`).
9. **Generated, vendored, synced and symlinked files**: need an `ignore`/`generatedFrom` marker, or checks report false positives.

Smallest useful extension, in order: `ignore` globs, a per-directory file allowlist with exceptions, `maxFiles`/`maxLines`. Items 3 to 5 need an import-graph or config-coverage check, not a manifest field.

## Drift measurement (2026-12-31): the drift checker was not built

After the experiments, the proposed next direction for `shelfmark` was to catch names and file
placements that had drifted. This measured how much real drift there is before building anything, at
commit `a645b1d2b`, read-only.

**Result: very little, and the proposed checker would have caught none of it.**

Drift meant a name that would mislead a search, or a file away from others of its kind against a
convention the repo follows. 1,479 code files were in scope. A subagent screened about 620 non-test
files from a short summary of each and about 860 test files by name, folder and imports, then checked
about 60 candidates against source or git history. The six cases it confirmed were spot-checked.

| Case | Strength |
|---|---|
| `__tests__/demo-diagram-page-client.test.ts` tests a file renamed to `demo/diagram-type-client.tsx` | Clear stale name |
| Four tests in `src/__tests__/` and one in `__tests__/` import only one package but sit outside its test folder | Debatable: later commits moved such tests into packages, while `CONTRIBUTING.md` still allows `src/__tests__/` |

- The export-name check skips files that export nothing, as tests do.
- A placement rule on file names cannot tell which package a test belongs to; only its imports do.
- No production source file was confirmed stale or misplaced. Those files were not read in full.
- About 30 more tests import one package plus its dependencies and were not counted. Counting them
  would give about 36 placement cases.

**Decision:** stop. No drift check or placement rule is added, and `shelfmark` stays as it is. One
repository with consistent conventions cannot show that drift is rare elsewhere. Measuring another
repository is the cheap way to reopen this.
