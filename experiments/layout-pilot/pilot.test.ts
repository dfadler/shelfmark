import assert from "node:assert/strict";
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import * as large from "./large.ts";
import * as small from "./project.ts";
import * as areas from "./areas.ts";
import * as ruled from "./rules.ts";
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

test("rules suite: graders, conformance, and guidance only in its own arms", () => {
  for (const layout of Object.keys(ruled.LAYOUTS))
    for (const [name, task] of Object.entries(ruled.TASKS)) {
      const root = realpathSync(mkdtempSync(join(tmpdir(), "pilot-")));
      ruled.render(root, layout);
      assert.equal(existsSync(join(root, ".claude/rules/shelfmark-src.md")), layout.endsWith("-rules"));
      assert.equal(existsSync(join(root, "CLAUDE.md")), layout.endsWith("-claude"));
      assert.equal(grade(root, name, layout, ruled), false, `${layout}/${name} passed unsolved`);
      assert.equal(ruled.conformance(root, layout, name).conforms, false);
      task.solve(root, layout);
      assert.equal(grade(root, name, layout, ruled), true, `${layout}/${name} failed solved`);
      const c = ruled.conformance(root, layout, name);
      assert.deepEqual([c.folderOk, c.kebabOk, c.conforms], [true, true, true], c.added.join());
      // a file in a per-entity folder with a camelCase name is caught on both counts
      writeFileSync(join(root, "src/invoice-extraThing.ts"), "");
      const bad = ruled.conformance(root, layout, name);
      assert.deepEqual([bad.folderOk, bad.kebabOk, bad.conforms], [false, false, false]);
      rmSync(root, { recursive: true, force: true });
    }
});

test("areas suite: distinct conventions, guidance per arm, graders and conformance", () => {
  assert.equal(new Set(areas.AREAS.map((a) => JSON.stringify(areas.manifest()[`packages/${a}/src`]))).size, areas.AREAS.length);
  for (const layout of Object.keys(areas.LAYOUTS))
    for (const [name, task] of Object.entries(areas.TASKS)) {
      const root = realpathSync(mkdtempSync(join(tmpdir(), "pilot-")));
      areas.render(root, layout);
      assert.equal(existsSync(join(root, ".claude/rules/shelfmark-packages-billing-src.md")), layout === "rules");
      assert.equal(existsSync(join(root, "CLAUDE.md")), layout === "claude");
      assert.equal(grade(root, name, layout, areas), false, `${layout}/${name} passed unsolved`);
      assert.equal(areas.conformance(root, layout, name).conforms, false);
      task.solve(root, layout);
      assert.equal(grade(root, name, layout, areas), true, `${layout}/${name} failed solved`);
      assert.equal(areas.conformance(root, layout, name).conforms, true, areas.conformance(root, layout, name).added.join());
      writeFileSync(join(root, "packages/billing/src/extraThing.ts"), "");
      assert.equal(areas.conformance(root, layout, name).conforms, false);
      rmSync(root, { recursive: true, force: true });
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
