# Layout pilot

Which file layout is cheapest for a coding agent? The same synthetic TypeScript codebase
(30 entities, 5 files each) is rendered five ways, and a headless agent does the same four
tasks in each. Only paths and import specifiers differ.

| Layout | Example path |
|---|---|
| `flat` | `src/coupon-service.ts` |
| `by-type` | `src/services/coupon-service.ts` |
| `by-feature` | `src/coupon/coupon-service.ts` |
| `deep-nested` | `src/domains/<domain>/coupon/service/coupon-service.ts` |
| `by-feature-short-names` | `src/coupon/service.ts` |

```bash
node run.ts
```

Run it from a terminal where `claude` is logged in. The default is 3 reps (60 runs) with
`--budget 20` (USD), checked between runs; each run is capped at $1. `--reps`, `--model`,
`--only` override. Raw rows go to `results/`. `node --test` checks the graders.

## Suites

`--suite small` is the table above. The default, `--suite large` (`large.ts`), has 150 entities
with similar names (`order`, `sales-order`, `draft-order`, ...), pricing partly in a shared table,
a shared surcharge, dead files under `src/legacy/`, and a fifth task that traces an unexplained charge.

`--suite naming` keeps the large suite flat and varies only file names: `names-accurate`,
`names-stale` (the tasks' target entities have swapped names), `names-misleading` (every file is
named for another entity and role) and `names-meaningless` (`mod-123.ts`). Code is unchanged, so
searching file contents still works; `placed` is not meaningful for the last two.

`--suite rules` (`rules.ts`) asks whether shelfmark's generated rules change behaviour: one codebase that
follows its convention and one that mixes two, each with no guidance, with the rules, or with a
hand-written `CLAUDE.md`. It needs `cargo`.

`--suite areas` (`areas.ts`) compares the same three arms across 40 packages that each have their own
convention.

## Limits of the small suite

- Synthetic, very regular code. Real repos have irregular names and cross-cutting modules.
- 150 small files. Layout may matter more, or differently, at 10x the size.
- No shell tool: the agent searches with Glob and Grep only.
- 3 reps per cell is enough to spot large gaps, not differences of a few percent.
