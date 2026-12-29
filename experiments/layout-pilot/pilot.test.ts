import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import * as large from "./large.ts";
import * as small from "./project.ts";
import { gatewayEnv, grade, parseStream, summarize } from "./run.ts";

test("every grader fails before the reference solution and passes after it, in every layout and suite", () => {
 for (const suite of [small, large, { ...large, LAYOUTS: large.NAMING }]) {
  const { LAYOUTS, TASKS, render, placedByConvention } = suite;
  for (const layout of Object.keys(LAYOUTS))
    for (const [name, task] of Object.entries(TASKS)) {
      const root = realpathSync(mkdtempSync(join(tmpdir(), "pilot-")));
      render(root, layout);
      task.seed?.(root, layout);
      assert.equal(grade(root, name, layout, suite), false, `${layout}/${name} passed unsolved`);
      task.solve(root, layout);
      assert.equal(grade(root, name, layout, suite), true, `${layout}/${name} failed solved`);
      if (name === "add-entity") assert.ok(placedByConvention(root, layout), `${layout} placement`);
      rmSync(root, { recursive: true, force: true });
    }
 }
});

test("stream parsing and summary", () => {
  const use = (name: string, input: object) => ({ type: "assistant", message: { content: [{ type: "tool_use", name, input }] } });
  const events = [
    use("Grep", {}),
    use("Read", { file_path: "a" }),
    use("Read", { file_path: "a" }),
    { type: "result", is_error: false, num_turns: 3, total_cost_usd: 0.5, usage: { input_tokens: 1, cache_creation_input_tokens: 2, cache_read_input_tokens: 3, output_tokens: 4 } },
  ];
  const m = parseStream(events.map((e) => JSON.stringify(e)).join("\n"));
  assert.deepEqual([m.inputTokens, m.searches, m.filesRead, m.error], [6, 1, 1, undefined]);
  const [s] = summarize([
    { layout: "flat", task: "a", pass: true, ...m },
    { layout: "flat", task: "a", pass: false, ...m },
  ]);
  assert.deepEqual([s!.passed, s!.inputTokens], ["1/2", 6]);
});

test("gateway env replaces host variables with the settings' connection", () => {
  const env = gatewayEnv({ PATH: "/bin", CLAUDE_CODE_X: "1", ANTHROPIC_API_KEY: "host" }, { ANTHROPIC_BASE_URL: "u", OTHER: "x" });
  assert.deepEqual(env, { PATH: "/bin", ANTHROPIC_BASE_URL: "u" });
  assert.throws(() => gatewayEnv({}, {}), /no ANTHROPIC_BASE_URL/);
});
