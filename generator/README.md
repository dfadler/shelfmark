# shelfmark

Declare directory structure and file naming once, in `shelfmark.json` at the repo root.

    cargo run -- path/to/repo/shelfmark.json          # write configs
    cargo run -- path/to/repo/shelfmark.json --check  # fail on violations or outdated output
    cargo test

Rust; `cargo install --path .` puts `shelfmark` on your PATH. See `example/shelfmark.json`.

## Manifest

Keys are directory globs relative to the manifest (`.` is the root). Unknown keys and case names are errors.

| Field | Meaning |
| - | - |
| `allow` | Directory names permitted directly inside. `[]` permits none. |
| `files` | `kebab-case`, `camelCase`, `PascalCase`, `snake_case`, `SCREAMING_SNAKE_CASE`, `lowercase`; combine with `\|`. Applies to subdirectories until a deeper key sets `files`. |
| `exports` | Filename pattern (one `*`, extension left off) → export the file must have, e.g. `"*-validator": "validate{name}"`. `{name}` is what `*` matched; case and `-_.` are ignored. Longest pattern wins. Applies to subdirectories until a deeper key sets `exports` (`{}` turns it off). |
| `why` | Explanation copied into the agent rule. |

## Output

- `.ls-lint.yml` covers `files` only. ls-lint has no rule for permitted child directories or export names, so CI must also run `--check`.
- `.claude/rules/shelfmark-*.md`, one per key, loaded when Claude reads, writes or edits a matching file. Files changed through shell commands do not load them.

`--check` also fails when a generated file is missing, edited or left over, and when a key matches no directory, so commit the generated files.

Generated files are overwritten on each run, and stale generated rules are removed. A file without the generator's marker is never overwritten.

## Limits

- Checked with ls-lint 2.3.2. It does not check dotfiles, extensionless files or directory names (`--check` covers `allow` only). Names with four or more dots are not matched.
- A naming rule covers every file in its directory. Conventional docs (`README.md`, `CLAUDE.md`, ...) are ignored; give data folders with their own casing a deeper key.
- `exports` covers JS/TS files and reads them with a regex: `export * from` and destructured exports are not seen. `index.*`, `.d.ts` and files that export nothing are skipped.
- Do not use a catch-all `exports` rule (`"*": "{name}"`) on existing code: on one real repository it flagged 80% of files, and none in a sample of 30 looked misnamed. Use it only for folders or patterns where each file is named after one export. See [findings](../experiments/layout-pilot/FINDINGS.md#the-same-rule-on-a-real-repository).
- No hook enforcement.
