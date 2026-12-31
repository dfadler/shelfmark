// Many directories, each with its own convention. Does a path-scoped rule per directory beat one
// hand-written CLAUDE.md that describes them all? Every area is "mixed": half its entities follow
// the area's convention and half use per-entity folders with camelCase names.
import { execFileSync } from "node:child_process";
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { source, type Task } from "./project.ts";

export const AREAS = (
  "accounts billing booking catalog checkout claims compliance content contracts crm delivery dispatch " +
  "fleet forecasting fulfilment grading hiring identity insurance inventory ledger lending licensing loyalty " +
  "marketing messaging onboarding payroll pricing procurement quoting rentals returns routing scheduling " +
  "shipping support taxation ticketing warehouse"
).split(" ");

const KINDS = ["model", "validator", "repository", "service", "handler"] as const;
type Kind = (typeof KINDS)[number];
type Set = Record<Kind, string>;
const FOLDERS: Set[] = [
  { model: "models", validator: "validators", repository: "repositories", service: "services", handler: "handlers" },
  { model: "domain", validator: "rules", repository: "store", service: "logic", handler: "api" },
  { model: "types", validator: "checks", repository: "data", service: "usecases", handler: "routes" },
  { model: "entities", validator: "guards", repository: "persistence", service: "operations", handler: "endpoints" },
];
const TAG: Set[] = [
  { model: "model", validator: "validator", repository: "repository", service: "service", handler: "handler" },
  { model: "shape", validator: "rule", repository: "store", service: "flow", handler: "api" },
  { model: "type", validator: "check", repository: "data", service: "case", handler: "route" },
  { model: "entity", validator: "guard", repository: "repo", service: "op", handler: "endpoint" },
];
// file name from an entity and a tag
const STYLES = [(e: string, t: string) => `${e}-${t}`, (e: string, t: string) => `${e}.${t}`, (e: string, t: string) => `${t}-${e}`, (e: string, t: string) => `${t}.${e}`];
// export names; `{}` is the entity
const EXPORTS: Omit<Set, "model">[] = [
  { validator: "validate{}", repository: "save{}", service: "create{}", handler: "create{}Handler" },
  { validator: "check{}", repository: "store{}", service: "make{}", handler: "handle{}" },
  { validator: "verify{}", repository: "persist{}", service: "open{}", handler: "post{}" },
  { validator: "assert{}", repository: "put{}", service: "build{}", handler: "{}Route" },
];

const pascal = (s: string) => s.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
const camel = (s: string) => pascal(s).replace(/^./, (c) => c.toLowerCase());

export function convention(area: string) {
  const n = (AREAS.indexOf(area) * 7) % 64; // 7 is coprime to 64, so no two areas match
  const [folders, style, verbs] = [FOLDERS[n % 4]!, (n >> 2) % 4, EXPORTS[(n >> 4) % 4]!];
  const exports: Set = { model: "{}", ...verbs };
  return {
    folders,
    name: (e: string, k: Kind) => STYLES[style]!(e, TAG[(n + 1) % 4]![k]),
    exports,
    path: (e: string, k: Kind) => `packages/${area}/src/${folders[k]}/${STYLES[style]!(e, TAG[(n + 1) % 4]![k])}.ts`,
    exportName: (e: string, k: Kind) => exports[k].replace("{}", pascal(e)),
  };
}

const EXISTING = ["invoice", "order", "customer", "product"];
const legacy = (area: string, e: string, k: Kind) => `packages/${area}/src/${e}/${camel(e)}${pascal(k)}.ts`;
const existingPath = (area: string) => (e: string, k: Kind) => (EXISTING.indexOf(e) % 2 ? legacy(area, e, k) : convention(area).path(e, k));

export const LAYOUTS: Record<string, true> = { none: true, rules: true, claude: true };

export const manifest = () =>
  Object.fromEntries(
    AREAS.map((a) => {
      const c = convention(a);
      return [
        `packages/${a}/src`,
        { allow: KINDS.map((k) => c.folders[k]), files: "kebab-case", exports: Object.fromEntries(KINDS.map((k) => [c.name("*", k), c.exports[k].replace("{}", "{name}")])) },
      ];
    }),
  );

export const claudeMd = () => `# Conventions

Each package groups its files by kind under \`packages/<package>/src/\`, in kebab-case, with no
per-entity folders. Packages differ. In the table, \`x\` is the entity in a file name and \`X\` the
entity in an export name.

| Package | ${KINDS.join(" | ")} |
|---|${KINDS.map(() => "---|").join("")}
${AREAS.map((a) => {
  const c = convention(a);
  return `| ${a} | ${KINDS.map((k) => `\`${c.folders[k]}/${c.name("x", k)}.ts\` exports \`${c.exports[k].replace("{}", "X")}\``).join(" | ")} |`;
}).join("\n")}
`;

function put(root: string, file: string, text: string) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

/** project.ts's source with this area's export names. */
function code(area: string, e: string, k: Kind, path: (e: string, k: Kind) => string) {
  const c = convention(area);
  const E = pascal(e);
  return source(e, k, path)
    .replace(new RegExp(`\\b(validate|save|create)${E}(Handler)?\\b`, "g"), (_, verb, handler) =>
      c.exportName(e, handler ? "handler" : verb === "validate" ? "validator" : verb === "save" ? "repository" : "service"));
}

export function render(root: string, layout: string) {
  put(root, "package.json", '{ "type": "module" }\n');
  put(root, "src/lib/ids.ts", "let n = 0;\nexport const nextId = (prefix: string) => `${prefix}-${++n}`;\n");
  put(root, "src/lib/money.ts", "export const percentOff = (cents: number, percent: number) => Math.round((cents * (100 - percent)) / 100);\n");
  for (const a of AREAS) for (const e of EXISTING) for (const k of KINDS) put(root, existingPath(a)(e, k), code(a, e, k, existingPath(a)));
  if (layout === "claude") put(root, "CLAUDE.md", claudeMd());
  if (layout !== "rules") return;
  put(root, "shelfmark.json", JSON.stringify(manifest()));
  const generator = join(import.meta.dirname, "../../generator/Cargo.toml");
  execFileSync("cargo", ["run", "--release", "--locked", "-q", "--manifest-path", generator, "--", join(root, "shelfmark.json")], { stdio: "pipe" });
  rmSync(join(root, "shelfmark.json"));
  rmSync(join(root, ".ls-lint.yml"));
}

export function conformance(root: string, _layout: string, task: string) {
  const [, entity, area] = task.match(/^add-(.+)-in-(.+)$/)!;
  const c = convention(area!);
  const before = new Set(AREAS.flatMap((a) => EXISTING.flatMap((e) => KINDS.map((k) => existingPath(a)(e, k)))));
  const added = globSync("packages/**/*.ts", { cwd: root }).filter((f) => !before.has(f)).sort();
  const folders = new Set(KINDS.map((k) => `packages/${area}/src/${c.folders[k]}`));
  const pathsOk = added.join() === KINDS.map((k) => c.path(entity!, k)).sort().join();
  const exportsOk = pathsOk && KINDS.every((k) => new RegExp(`export (function|type|const|interface|class) ${c.exportName(entity!, k)}\\b`).test(readFileSync(join(root, c.path(entity!, k)), "utf8")));
  return { added, folderOk: added.length > 0 && added.every((f) => folders.has(dirname(f))), pathsOk, exportsOk, conforms: pathsOk && exportsOk };
}

function addEntity(entity: string, area: string): [string, Task] {
  const c = convention(area);
  const handlers = EXPORTS.map((v) => v.handler.replace("{}", pascal(entity)));
  return [`add-${entity}-in-${area}`, {
    prompt: `Add a \`${entity}\` entity to the \`${area}\` package, following that package's conventions, including its handler. Its bulk discount is 10% from quantity 20, its flat fee is 250 cents and its maximum quantity is 50.`,
    solve: (root) => {
      for (const k of KINDS) {
        const text = readFileSync(join(root, c.path("invoice", k)), "utf8")
          .replaceAll("invoice", entity)
          .replaceAll("Invoice", pascal(entity))
          .replace(/>= \d+\) total = percentOff\(total, \d+\)/, ">= 20) total = percentOff(total, 10)")
          .replace(/total \+= \d+/, "total += 250")
          .replace(/input\.quantity > \d+/, "input.quantity > 50");
        put(root, c.path(entity, k), text);
      }
    },
    // any of the handler spellings, anywhere in the area: naming is graded by conformance()
    grader: () => `const names = ${JSON.stringify(handlers)};
let create;
for (const file of globSync("packages/${area}/src/**/*.ts")) {
  const name = names.find((n) => readFileSync(file, "utf8").includes("function " + n + "("));
  if (name) create = (await import("./" + file))[name];
}
assert.ok(create, "handler not found");
for (const q of [19, 20]) assert.equal(create({ quantity: q, unitCents: 1000 }).data.totalCents, q === 20 ? 18250 : 19250);
assert.equal(create({ quantity: 51, unitCents: 1 }).status, 400);`,
  }];
}

// spread through the table, so position in CLAUDE.md is not the same for every task
export const TASKS: Record<string, Task> = Object.fromEntries(
  [["warranty", "billing"], ["rebate", "fleet"], ["waiver", "payroll"], ["deposit", "ticketing"]].map(([e, a]) => addEntity(e!, a!)),
);
