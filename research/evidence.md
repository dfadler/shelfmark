# File organization: what is actually measured

Collected 2026-12-28. Labels: **measured**, **vendor-documented**, **opinion**.
"Opened" means the page was fetched and read through a summarizing fetch tool, not line by line. Check exact figures against the source before publishing them. **[snippet]** means seen only in a search result.

## Bottom line

- No study found that manipulates directory layout or file naming alone and measures agent or human performance. This is the main gap. Searches were not exhaustive.
- The best-measured layout effect is on JS/TS barrel files (build, test, editor). It is mostly vendor case studies and blogs.
- For build and cache, what matters is the dependency graph and cache-key width, not where folders sit.
- For agents, code cleanliness and size moved tokens a little and did not move success. Context files cost more and did not reliably help.

## (a) Build times

| # | Practice | Label | What was measured, on what | Source |
|---|---|---|---|---|
| 1 | Remove barrel files | measured (vendor case study) | Jira frontend, over 90k files codemodded: build minutes per commit -75%. No absolute times or method given. Mostly from running fewer affected tasks. | https://www.atlassian.com/blog/atlassian-engineering/faster-builds-when-removing-barrel-files |
| 2 | Keep the module graph small | measured (synthetic) | Module graph construction, empty files with only imports, M1 Air: 500 modules 0.15s, 10k 3.12s, 50k 48s. Its "60-80% faster" claim is not backed by a shown measurement. | https://marvinh.dev/blog/speeding-up-javascript-ecosystem-part-7/ |
| 3 | TS: narrow `include`, project references, 5-20 evenly sized projects, group files edited together | vendor-documented | No numbers. Says directory structure can guide the project split. Says nothing about barrels. | https://raw.githubusercontent.com/wiki/microsoft/TypeScript/Performance.md |
| 4 | Incremental/parallel build graph (Bazel) | measured | 70 long-build OSS projects, 102,232 incremental experiments: median 4.2x (generic CI cache) and 4.7x (Bazel cache) over clean; 12.8x parallel speedup at 16. Does **not** test target or directory granularity. | https://arxiv.org/abs/2405.00796 |
| 5 | Rust: wide crate graph, not a chain; keep generics and serde out of base crates | opinion (expert) | No controlled comparison. | https://matklad.github.io/2021/09/04/fast-rust-builds.html |

No evidence found: nesting depth, files per directory, or file naming affecting build time.

## (b) Test times

| # | Practice | Label | What was measured | Source |
|---|---|---|---|---|
| 6 | Remove barrel files | measured (vendor case study) | Jira: local single tests about 50% faster on average (some 10x). CI unit tests per build 1600 to 200, integration 130 to 20, visual 50 to 25. | row 1 |
| 7 | Same, smaller scale | measured (blogs) **[snippet]** | One Jest test 105s to 10s (Navan). Tiny benchmark 2.61s to 1.32s. | https://navan.com/blog/unit-tests-reclaimed-developer-velocity and https://dev.to/tassiofront/barrel-files-and-why-you-should-stop-using-them-now-bc4 |
| 8 | Vitest: avoid broad barrel imports in tests, set `test.dir`, use a file-name pattern to group `isolate: false` tests | vendor-documented | Mechanism only: isolation re-evaluates the shared graph per file. A case where file naming has a direct functional use. | https://vitest.dev/guide/improving-performance |

No evidence found: co-located tests vs a `__tests__/` tree affecting run time.

## (c) AI coding agents

| # | Practice | Label | What was measured | Source |
|---|---|---|---|---|
| 9 | Cleaner code | measured | 6 minimal-pair repos, 33 tasks, 660 Claude Code (Sonnet 4.6) trials: pass rate unchanged (91.3 vs 92.1%), input tokens -7.1%, file revisits -34%, files read +3.2%. Mixes many edits, not layout alone. Noisy (about 2.5x trial variance). Authors are tied to a code-quality vendor (SonarSource repos). | https://arxiv.org/html/2605.20049 |
| 10 | Smaller, healthier files | measured (observational) | 465 agent PRs, review+fix pipeline, 3 models: each CodeHealth point (CodeScene metric) goes with 3.5-6.1% fewer tokens. An exploratory refit suggests size of files read absorbs the effect. Association only. Only first 100k of 217k chars read. | https://arxiv.org/html/2610.21914 |
| 11 | File size/architecture of **instruction** files | measured | 1,650 Claude Code sessions, 2 TS codebases: instruction file size, position, architecture, contradictions had no detectable effect on adherence. Not about source layout. | https://arxiv.org/abs/2605.10039 |
| 12 | AGENTS.md / repository overviews | measured | 138 tasks in 12 repos plus SWE-bench Lite, 4 agent/model pairs: no significant success change (human-written about +2.4%, n.s.), cost +20% or more, overviews did not get agents to relevant files faster. Python only. | https://arxiv.org/html/2602.11988v3 |
| 13 | Show the agent repo structure as a graph | measured | 4 multimodal models: hybrid text+visual cuts input tokens up to 26% with accuracy held. Presentation, not on-disk layout. | https://arxiv.org/abs/2606.14061 |
| 14 | Better localization tooling | measured | SWE-Bench: localization tool cut total tokens 23% and raised resolve rate 5.95 points. Shows search cost is a real lever; does not vary layout. | https://arxiv.org/abs/2606.24820 |
| 15 | Let the agent explore over many turns | measured | 105 multi-file issues, 3 Python repos: plain multi-turn loop F1 0.695 vs 0.199 model alone. Added structure (domain-agent registry) slightly hurt. | https://arxiv.org/abs/2606.11976 |
| 16 | Meaningful identifiers | measured **[snippet]** | Models do markedly worse on code with obfuscated identifiers. Identifiers, not file names. | https://arxiv.org/abs/2510.03178 |
| 17 | Per-directory CLAUDE.md, path-scoped rules, keep each under 200 lines, block reads of generated/vendored code, use LSP | vendor-documented | No numbers. Says large codebases can fill context with unrelated instructions and reads. | https://code.claude.com/docs/en/large-codebases and https://code.claude.com/docs/en/memory |
| 18 | Descriptive paths and names as signals | vendor-documented | Anthropic: folder hierarchy and naming are signals (`test_utils.py` in `tests/` vs `src/core_logic/`); size hints at complexity. No measurement. | https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents |
| 19 | Test naming schemes, do not assume | vendor-documented | Anthropic found prefix vs suffix namespacing of **tools** had non-trivial, model-dependent eval effects. Not files. | https://www.anthropic.com/engineering/writing-tools-for-agents |
| 20 | "Files under 300 lines, feature folders" | opinion **[snippet]** | None. | https://developertoolkit.ai/en/shared-workflows/context-management/file-organization/ |

No evidence found: agent effect of file naming case, nesting depth, feature vs type folders, or test co-location.

## (d) Tooling

| # | Practice | Label | What it says | Source |
|---|---|---|---|---|
| 21 | Package boundaries set cache scope (Turborepo) | vendor-documented | A change inside a package invalidates that package; a change in a package the root depends on, or a `globalDependencies` file, invalidates everything. | https://turborepo.dev/docs/crafting-your-repository/caching |
| 22 | ESLint `--cache` | vendor-documented | Per-file cache; does not track cross-file dependencies, so type-aware and import rules can go stale. | https://eslint.org/docs/latest/use/command-line-interface#caching |
| 23 | Editor type info | measured (vendor case study) | Jira TS highlighting over 30% faster after barrel removal. | row 1 |

No evidence found: controlled measurement of layout on CI cache hit rate. An Nx case study (under 20% to 57% after splitting into projects) is **[snippet]** and vendor marketing.

## (e) Human productivity

| # | Practice | Label | What was measured | Source |
|---|---|---|---|---|
| 24 | Reduce navigation cost | measured (old, observational) | 10 developers, 5 tasks, 70 minutes, small unfamiliar Java system, Eclipse 2.1: 35% of time on the mechanics of navigating within and between files. Layout was not varied. | https://faculty.washington.edu/ajko/papers/Ko2006SeekRelateCollect.pdf |
| 25 | Feature-based folders, consistent file naming | opinion | No controlled study found that varies directory structure or file naming. Identifier-naming experiments exist but are about names inside code. | https://arxiv.org/pdf/2206.11102 (mapping study of comprehension experiments) **[snippet]** |

## Prior art: declare/enforce structure, or generate agent rules

Opened:

| Tool | Does | Gap vs "one manifest drives linters and agent rules" |
|---|---|---|
| [ls-lint](https://github.com/loeffel-io/ls-lint) | YAML rules for file and directory names, plus required files | No agent rules |
| [eslint-plugin-project-structure](https://github.com/Igorkowalski94/eslint-plugin-project-structure) | Folder tree, naming, import independence, file composition | JS/TS only, no agent rules |
| [Ruler](https://github.com/intellectronica/ruler) | `.ruler/` Markdown to each agent's config, MCP, skills; CI drift check | Prose in, prose out; no structure linting |
| [rulesync](https://github.com/dyoshikawa/rulesync) | Same idea, many targets | No structure linting documented |
| [Nx configure-ai-agents](https://nx.dev/docs/features/enhance-ai) | Installs skills and MCP exposing the project graph and tags | Page does not say boundary rules become agent rules |

**[snippet]** only: [Archie](https://github.com/BitRaptors/Archie) (infers a blueprint from code, generates AGENTS.md, per-folder CLAUDE.md, hooks; the closest neighbor, open it before building), [agents-md-architect](https://github.com/sowadalmughni/agents-md-architect), [activate-agentmd](https://github.com/Aaditya1273/Agent.md).

Not opened, listed from background knowledge: dependency-cruiser, Nx module boundaries, ArchUnit, Import Linter, Packwerk, Steiger (Feature-Sliced Design), Bazel visibility, EditorConfig.

No established tool was found that takes one declarative manifest and emits **both** linter config and agent rules. That rests on two searches, so treat it as "not found", not "does not exist".

## Experiment: agent performance on two layouts of one repo

1. **Repo and arms.** One real TS or Python repo with a good test suite. Arm A: original. Arm B: the same code moved by a codemod. Vary **one** factor first (suggest barrel files removed, or type-based vs feature-based folders). Behavior, identifiers and comments identical; both arms pass the same tests.
2. **Tasks.** 20-30 tasks from real history, graded by hidden tests at the public surface, mixing single-file, multi-file and "where is X" tasks. Prompts must not name paths. Include a few layout-insensitive controls.
3. **Runs.** Pinned model and harness, no context files (add as a second factor later), at least 10 runs per task per arm, randomized order, fresh clone, git history removed.
4. **Metrics.** Primary: pass rate and input tokens. Secondary: files read before first correct file, searches, revisits, wall time, cost. Separately record cold/warm build, test, and type-check time.
5. **Analysis.** Paired by task, mixed model or bootstrap over tasks. Pre-register the primary metric. Expect single-digit percent effects with large variance (row 9), so run a pilot to size n.
6. **Threats.** Model may have memorized the public layout (use a private or recent repo); codemod leaves stale paths in docs/config; one repo does not generalize.
