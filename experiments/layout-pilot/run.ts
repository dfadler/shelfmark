// Usage: node run.ts [--reps 3] [--model sonnet] [--budget 20] [--only layout,...] [--gateway] [--suite large|small|naming|rules|areas]
// Runs every layout x task x rep with a headless agent, grades it, and prints a summary.
// Uses the `claude` CLI's own login. With --gateway it instead uses the gateway set under "env" in
// ~/.claude/settings.json (which --restricted would otherwise skip), so it also works inside the desktop app.
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import * as areas from "./areas.ts";
import * as large from "./large.ts";
import * as small from "./project.ts";
import * as rules from "./rules.ts";
import { graderScript } from "./project.ts";

const SUITES = { small, large, naming: { ...large, LAYOUTS: large.NAMING }, rules, areas };

export function parseStream(jsonl: string) {
  const events = jsonl.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const result = events.findLast((e) => e.type === "result");
  if (!result) throw new Error("no result event");
  const calls = events
    .filter((e) => e.type === "assistant")
    .flatMap((e) => e.message.content.filter((c: any) => c.type === "tool_use"));
  const u = result.usage;
  return {
    // the alias passed with --model can move, so record what actually ran
    resolvedModel: events.find((e) => e.subtype === "init")?.model as string | undefined,
    error: result.is_error ? String(result.result ?? result.subtype) : undefined,
    inputTokens: u.input_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens,
    outputTokens: u.output_tokens as number,
    costUsd: result.total_cost_usd as number,
    turns: result.num_turns as number,
    searches: calls.filter((c: any) => c.name === "Glob" || c.name === "Grep").length,
    filesRead: new Set(calls.filter((c: any) => c.name === "Read").map((c: any) => c.input.file_path)).size,
  };
}

export function grade(root: string, task: string, layout: string, suite: Pick<typeof small, "TASKS"> = small): boolean {
  writeFileSync(join(root, "grade.mjs"), graderScript(suite.TASKS[task]!, layout));
  // agent-written code runs here: allow reading the project only, no writes, processes or network fs
  const r = spawnSync(process.execPath, ["--permission", `--allow-fs-read=${root}`, "grade.mjs"], { cwd: root, timeout: 30_000 });
  return r.status === 0;
}

export function gatewayEnv(shell: NodeJS.ProcessEnv, settings: Record<string, string>) {
  // drop the desktop app's host variables, then add only the connection and model settings
  const kept = Object.entries(shell).filter(([k]) => !/^(CLAUDE_CODE_|ANTHROPIC_)/.test(k));
  const added = Object.entries(settings).filter(([k]) => k.startsWith("ANTHROPIC_"));
  if (!settings.ANTHROPIC_BASE_URL) throw new Error("--gateway: no ANTHROPIC_BASE_URL under env in ~/.claude/settings.json");
  return Object.fromEntries([...kept, ...added]);
}

// no user settings, plugins, hooks or memory, so only the layout varies
const ISOLATED = ["--safe-mode", "--restricted"];
// --safe-mode also turns off project rules; this loads the project's and still skips the user's
const PROJECT_RULES = ["--setting-sources", "project"];

function agent(cwd: string, prompt: string, model: string, env: NodeJS.ProcessEnv, isolation: string[]) {
  const r = spawnSync(
    "claude",
    [
      "-p", prompt, "--model", model, "--output-format", "stream-json", "--verbose",
      ...isolation, "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence",
      "--tools", "Read,Glob,Grep,Edit,Write", "--permission-mode", "acceptEdits", "--max-budget-usd", "1",
    ],
    { cwd, env, encoding: "utf8", input: "", maxBuffer: 64 * 1024 * 1024, timeout: 600_000 },
  );
  if (!r.stdout) throw new Error(r.stderr || String(r.error));
  return parseStream(r.stdout);
}

const median = (xs: number[]) => {
  const s = xs.toSorted((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)]! + s[Math.ceil((s.length - 1) / 2)]!) / 2;
};

export function summarize(rows: any[]) {
  return [...new Set(rows.map((r) => r.layout))].map((layout) => {
    const mine = rows.filter((r) => r.layout === layout);
    // median per task, then summed, so one task with more surviving reps cannot skew a layout
    const perTask = (key: string) =>
      [...new Set(mine.map((r) => r.task))].reduce((sum, t) => sum + median(mine.filter((r) => r.task === t).map((r) => r[key])), 0);
    return {
      layout,
      passed: `${mine.filter((r) => r.pass).length}/${mine.length}`,
      ...(mine[0].conforms === undefined ? {} : { conforms: `${mine.filter((r) => r.conforms).length}/${mine.length}` }),
      inputTokens: Math.round(perTask("inputTokens")),
      outputTokens: Math.round(perTask("outputTokens")),
      searches: perTask("searches"),
      filesRead: perTask("filesRead"),
      costUsd: +perTask("costUsd").toFixed(3),
    };
  });
}

function main() {
  const { values } = parseArgs({
    options: {
      reps: { type: "string", default: "3" },
      model: { type: "string", default: "sonnet" },
      budget: { type: "string", default: "20" },
      only: { type: "string" },
      suite: { type: "string", default: "large" },
      gateway: { type: "boolean", default: false },
    },
  });
  if (!(values.suite in SUITES)) throw new Error(`unknown suite "${values.suite}"`);
  const suite = SUITES[values.suite as keyof typeof SUITES];
  const { LAYOUTS, TASKS, render } = suite;
  const layouts = values.only?.split(",") ?? Object.keys(LAYOUTS);
  for (const l of layouts) if (!LAYOUTS[l]) throw new Error(`unknown layout "${l}"`);
  const reps = Number(values.reps);
  const budget = Number(values.budget);
  if (!(reps >= 1) || !(budget > 0)) throw new Error("--reps and --budget must be positive numbers");

  const env = values.gateway
    ? gatewayEnv(process.env, JSON.parse(readFileSync(join(homedir(), ".claude/settings.json"), "utf8")).env ?? {})
    : process.env;

  const results = join(import.meta.dirname, "results");
  mkdirSync(results, { recursive: true });
  const out = join(results, `${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
  const jobs = layouts.flatMap((layout) =>
    Object.keys(TASKS).flatMap((task) => Array.from({ length: reps }, (_, rep) => ({ layout, task, rep }))),
  );
  // random order, so drift in the service does not line up with a layout
  const order = jobs.map((j) => [Math.random(), j] as const).sort((a, b) => a[0] - b[0]).map(([, j]) => j);

  const rows: any[] = [];
  let spent = 0;
  for (const [i, { layout, task, rep }] of order.entries()) {
    if (spent >= budget) {
      console.log(`budget of $${budget} reached after ${i} of ${order.length} runs`);
      break;
    }
    const root = realpathSync(mkdtempSync(join(tmpdir(), "run-")));
    render(root, layout);
    TASKS[task]!.seed?.(root, layout);
    const metrics = values.suite === "rules" || values.suite === "areas"
      ? agent(root, TASKS[task]!.prompt, values.model, { ...env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" }, PROJECT_RULES)
      : agent(root, TASKS[task]!.prompt, values.model, env, ISOLATED);
    spent += metrics.costUsd;
    // an API or auth failure says nothing about the layout; stop instead of recording noise
    if (metrics.error) throw new Error(`run ${i + 1} failed: ${metrics.error}`);
    const row = {
      suite: values.suite, layout, task, rep, model: values.model, ...metrics,
      pass: grade(root, task, layout, suite),
      placed: task === "add-entity" && "placedByConvention" in suite ? suite.placedByConvention(root, layout) : undefined,
      ...("conformance" in suite ? suite.conformance(root, layout, task) : {}),
    };
    rows.push(row);
    appendFileSync(out, JSON.stringify(row) + "\n");
    console.log(`${i + 1}/${order.length} ${layout} ${task} #${rep} ${row.pass ? "pass" : "FAIL"} $${spent.toFixed(2)} total`);
    // a failed project is kept, so you can see what the agent actually did
    if (row.pass && (row as any).conforms !== false) rmSync(root, { recursive: true, force: true });
    else console.log(`  kept ${root}`);
  }
  console.table(summarize(rows));
  console.log(`rows: ${out}`);
}

if (import.meta.main) main();
