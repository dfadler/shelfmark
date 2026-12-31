# shelfmark

Declare a repo's directory structure and file naming once, then give coding agents the rules and
check that the code follows them.

`shelfmark` reads `shelfmark.json` and writes:

- `.claude/rules/shelfmark-*.md`, path-scoped rules for Claude Code
- `.ls-lint.yml`, for file name casing with [ls-lint](https://ls-lint.org)

`--check` covers permitted directories, required export names and out-of-date generated files.

    cargo install --path generator
    shelfmark path/to/repo/shelfmark.json          # write configs
    shelfmark path/to/repo/shelfmark.json --check  # fail on violations or outdated output

The manifest fields and limits are in [generator/README.md](generator/README.md).

## What has been measured

Experiments with one model on synthetic TypeScript code. They show large effects only.

- **Directory layout made little difference** to an agent.
- **Wrong file names caused failed tasks.** Meaningless names cost tokens but not correctness.
- **In a codebase mixing two conventions, the generated rules decided where new files went.** In a
  consistent one they did not change placement or naming.
- **Generated rules did not beat a hand-written `CLAUDE.md`** on conformance.

Numbers and limits are in [the findings](experiments/layout-pilot/FINDINGS.md).

This is a personal project, built for my own repos and tried with Claude Code only.

## Layout

| Folder | Contents |
|---|---|
| [generator/](generator/) | The Rust CLI |
| [experiments/layout-pilot/](experiments/layout-pilot/) | Experiment harness and results |
| [research/](research/evidence.md) | Published evidence and prior art |
| [audit/](audit/zombie-mermaid.md) | Audit of one real repository |

## License

[MIT](LICENSE)
