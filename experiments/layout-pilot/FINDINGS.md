# Findings: does layout or naming affect a coding agent?

Runs from 2026-12-29 (UTC). Model `claude-sonnet-5-6[1m]` through a gateway, Claude Code 2.1.348,
tools limited to Read, Glob, Grep, Edit and Write. The harness and suites are described in
[README.md](README.md).

## Answer so far

- **Layout made little difference.** No layout won clearly in the larger suite.
- **File names mattered.** Wrong names caused failures. Meaningless names cost tokens but not correctness.

"Input tokens" below is the median per task, summed over the suite's tasks. Lower is cheaper.

## Layout: small suite (30 entities, 4 tasks, 2 reps over two batches)

| Layout | Passed | Input tokens | vs. flat |
|---|---|---|---|
| `flat` | 8/8 | 129,930 | |
| `by-feature-short-names` | 8/8 | 131,992 | +2% |
| `by-feature` | 8/8 | 141,222 | +9% |
| `by-type` | 8/8 | 142,129 | +9% |
| `deep-nested` | 8/8 | 159,578 | +23% |

## Layout: large suite (150 similarly named entities, 5 tasks, 4 reps over two batches)

| Layout | Passed | Input tokens | vs. flat |
|---|---|---|---|
| `flat` | 20/20 | 268,692 | |
| `by-feature-short-names` | 20/20 | 272,093 | +1% |
| `by-type` | 20/20 | 291,374 | +8% |
| `by-feature` | 20/20 | 310,811 | +16% |
| `deep-nested` | 20/20 | 311,500 | +16% |

Runs of the same layout and task varied by up to 1.9x in input tokens (median 1.3x), which is
larger than the gaps between layouts. Treat the order as unproven.

## Naming: large suite, flat layout, identical code

| File names | Passed | Input tokens | vs. accurate |
|---|---|---|---|
| Accurate | 15/15 | 249,450 | |
| Stale: the tasks' target entities have swapped names | 19/25 | 335,296 | +34% |
| Misleading: every file named for another entity and role | 12/15 | 353,893 | +42% |
| Meaningless: `mod-123.ts` | 15/15 | 434,378 | +74% |

The stale row includes a second batch of 10 runs (9 passed), made to inspect a failure.

All failures (9) were in `change-limit` and `add-field`, under stale or misleading names.

One `change-limit` failure under stale names was inspected. Asked to raise the limit for every kind
of order, the agent edited the five files named `*-order-validator.ts`. They held the quote
validators, so five wrong files changed and no right ones. The agent trusted the file name over the
function name inside it. The `add-field` failures were not inspected.

## What this led to

`shelfmark --check` (in `generator/`) can require a file's name to match what it exports (the `exports`
manifest field). Run against the large suite it flagged 0 of the accurately named files, 82 under
stale names and 776 under misleading and meaningless names.

## The same rule on a real repository

Run on 2026-12-29 against a copy of the tracked files of
[zombie-mermaid](https://github.com/dfadler/zombie-mermaid), local commit `cae85d047`, with the
catch-all `{".": {"exports": {"*": "{name}"}}}`. It flagged **382 of 476** source files that export
something (80%).

| Why flagged | Files |
|---|---|
| An export contains the whole file name (`parseX` in `x.ts`) | 127 |
| Name and exports share some words | 106 |
| Name and exports share no word | 98 |
| One export has all the name's words, in another order | 28 |
| Test or config file | 13 |
| The name's words are spread over several exports | 10 |

In a random sample of 30 from the two "share" rows, each file name fairly described its export names,
so none looked like a real mistake. File contents and the other flagged files were not checked.

The rule assumes a file is named after one thing it exports, which the synthetic suites always did.
In the real code many names describe a topic and the file exports several things (`color-utils.ts`).
Accepting every file whose name's words appear anywhere in its exports would still flag 217 (46%).

Narrow rules may still help: in `demo/components`, 19 of 62 `.tsx` files were flagged, and a folder
prefix such as `editor-color-field` exporting `ColorField` fits an `"editor-*": "{name}"` pattern.
This was not tested further.

## Limits

- Synthetic, very regular code. Real repositories have irregular names and cross-cutting modules.
- The stale swaps sit exactly on the files the tasks need, so this is close to a worst case.
- The agent could not run code or tests, which might catch a wrong-file edit.
- One model, and 2 to 5 runs per cell: enough for large gaps only.

## Do the generated rules change what an agent does?

80 runs on 2026-12-30, same model and tools, 10 per cell. Unlike the runs above, these load project
settings (`--setting-sources project`), because `--safe-mode` turns project rules off; a canary run
confirmed the difference. Two tasks each add an entity (`warranty`, `gift card`). The code is the
small suite's 30 entities. "Conforming" means exactly five new files, in the by-type folders, with
kebab-case names. The prompts name no paths.

| Codebase | Rules | Passed | Conforming | Input tokens |
|---|---|---|---|---|
| Consistent: every entity follows the convention | none | 20/20 | 20/20 | 83,189 |
| Consistent | generated | 20/20 | 20/20 | 69,686 |
| Mixed: half the entities use `src/coupon/couponService.ts` | none | 20/20 | **7/20** | 99,124 |
| Mixed | generated | 20/20 | **20/20** | 86,500 |

- **In a mixed codebase the rules decided where new files went.** All 13 misses without rules copied
  the other convention: a per-entity folder with camelCase names.
- **In a consistent codebase they changed nothing about placement or naming;** the code was enough.
- Code behaviour passed in every run. Median input tokens were lower with rules in both codebases;
  the spread between runs was not analyzed, so treat that as unproven.

Limits: nothing in the mixed code says which convention is intended, so this is the case where a
rule can help most. It shows the generated rule loads and is followed, not that generated rules beat
a hand-written `CLAUDE.md`, which the next section tests. The rule combined folders, casing and export
names, so their separate effects are unknown. Synthetic code, two near-identical tasks, one model.

## Do generated rules beat a hand-written `CLAUDE.md`?

Not here. 80 more runs on 2026-12-30, same model, tools, tasks and flags, 10 per cell. The
`CLAUDE.md` arms get one short root file giving the manifest's facts in prose (folders, casing,
export names; the text is `CLAUDE_MD` in `rules.ts`) and no generated rule. The rules arms were
rerun in the same random order.

| Codebase | Guidance | Passed | Conforming | Input tokens |
|---|---|---|---|---|
| Consistent | hand-written `CLAUDE.md` | 20/20 | 20/20 | 70,253 |
| Consistent | generated rules | 20/20 | 20/20 | 69,697 |
| Mixed | hand-written `CLAUDE.md` | 20/20 | 20/20 | 71,022 |
| Mixed | generated rules | 20/20 | 20/20 | 86,685 |

- **Placement and naming: a tie.** Both put all five files where the manifest says, every time.
- **In the mixed codebase the rules cost more input.** Median per run was about 43,000 tokens
  against 35,000 for `CLAUDE.md`, in both tasks, and every rules run was above every `CLAUDE.md`
  run. Why was not analyzed; output tokens and cost were close.

Limits: one small directory tree, so one short file holds everything. Path-scoped rules are meant
for many directories with different conventions, which was not tested. I wrote the `CLAUDE.md`
knowing the tasks and the manifest, so it is about as good as a hand-written file gets, and nothing
here tests whether it stays accurate as the code changes.

## Do path-scoped rules beat one file when there are many directories?

This run could not tell: the agent placed and named files correctly even with no guidance.

60 runs on 2026-12-30, same model and flags, 20 per arm (4 tasks, 5 reps). `areas.ts` renders 40
packages, each with its own folder names, file name pattern and export names, 800 source files in
all. In every package half the entities break its convention with per-entity camelCase folders. The
`CLAUDE.md` arm gets one 40-row table (about 8,800 characters); the rules arm gets 40 generated
rules, of which the ones matching the files it reads load. A probe confirmed both.

| Guidance | Passed | Conforming | Input tokens | Output tokens | Files read |
|---|---|---|---|---|---|
| none | 20/20 | 20/20 | 236,430 | 16,942 | 52 |
| generated rules | 20/20 | 20/20 | 212,519 | 12,743 | 30 |
| hand-written `CLAUDE.md` | 20/20 | 20/20 | 211,631 | 10,738 | 20 |

Figures are the median per task, summed over the four tasks. "Conforming" means exactly the five
expected files, each exporting the expected name.

- **No arm can be ranked on conformance.** All 60 runs were correct, so guidance had nothing to fix.
  In the earlier mixed codebase, 13 of 20 runs without guidance got it wrong. Why this one did not
  was not analyzed. It differs in several ways, including the prompt, which names the package and
  asks for its conventions.
- **Cost:** rules and `CLAUDE.md` used about the same input. Both used less than no guidance.
  `CLAUDE.md` had the lowest output and read the fewest files. The spread between runs was large.

## Data

The raw rows behind these tables are committed in `results/`, one JSON object per run. Git still ignores
new files there, so add a later batch with `git add -f`.
