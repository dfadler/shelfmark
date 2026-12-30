// Do shelfmark's generated rules change what an agent does? Each codebase is rendered with no guidance,
// with the generated rules, and with a hand-written CLAUDE.md. "consistent" follows one convention everywhere; "mixed" keeps it for half the
// entities and puts the other half in per-entity folders with camelCase file names.
import { execFileSync } from "node:child_process";
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ENTITIES, source, type Task } from "./project.ts";

const ROLES = ["model", "validator", "repository", "service", "handler"] as const;
type Role = (typeof ROLES)[number];
const DIR: Record<Role, string> = { model: "models", validator: "validators", repository: "repositories", service: "services", handler: "handlers" };

const intended = (e: string, r: Role) => `src/${DIR[r]}/${e}-${r}.ts`;
const legacy = (e: string, r: Role) => `src/${e}/${e}${r[0]!.toUpperCase()}${r.slice(1)}.ts`;
type PathFn = typeof intended;
const mixed: PathFn = (e, r) => (ENTITIES.indexOf(e) % 2 ? legacy(e, r) : intended(e, r));

export const LAYOUTS: Record<string, PathFn> = {
  "consistent-none": intended,
  "consistent-rules": intended,
  "mixed-none": mixed,
  "mixed-rules": mixed,
  "consistent-claude": intended,
  "mixed-claude": mixed,
};

export const MANIFEST = {
  src: {
    allow: [...Object.values(DIR), "lib"],
    files: "kebab-case",
    exports: {
      "*-model": "{name}",
      "*-validator": "validate{name}",
      "*-repository": "save{name}",
      "*-service": "create{name}",
      "*-handler": "create{name}Handler",
    },
  },
};

// What a person might write by hand: the manifest's facts in a few lines of prose.
export const CLAUDE_MD = `# Conventions

- Code is grouped by kind under \`src/\`: \`models/\`, \`validators/\`, \`repositories/\`, \`services/\`,
  \`handlers/\`, with shared helpers in \`lib/\`. No per-entity folders.
- Name files \`<entity>-<kind>.ts\` in kebab-case, for example \`src/services/invoice-service.ts\`.
- Each file exports what its name says: \`invoice\`, \`validateInvoice\`, \`saveInvoice\`,
  \`createInvoice\`, \`createInvoiceHandler\`.
`;

function put(root: string, file: string, text: string) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

export function render(root: string, layout: string) {
  const path = LAYOUTS[layout]!;
  put(root, "package.json", '{ "type": "module" }\n');
  put(root, "src/lib/ids.ts", "let n = 0;\nexport const nextId = (prefix: string) => `${prefix}-${++n}`;\n");
  put(root, "src/lib/money.ts", "export const percentOff = (cents: number, percent: number) => Math.round((cents * (100 - percent)) / 100);\n");
  for (const e of ENTITIES) for (const r of ROLES) put(root, path(e, r), source(e, r, path));
  if (layout.endsWith("-claude")) put(root, "CLAUDE.md", CLAUDE_MD);
  if (!layout.endsWith("-rules")) return;
  put(root, "shelfmark.json", JSON.stringify(MANIFEST));
  const generator = join(import.meta.dirname, "../../generator/Cargo.toml");
  execFileSync("cargo", ["run", "--release", "--locked", "-q", "--manifest-path", generator, "--", join(root, "shelfmark.json")], { stdio: "pipe" });
  // the agent gets only the rule: the manifest and linter config are not part of the treatment
  rmSync(join(root, "shelfmark.json"));
  rmSync(join(root, ".ls-lint.yml"));
}

/** Where did the new entity's files go, and what are they called? */
export function conformance(root: string, layout: string, task: string) {
  const entity = task.replace("add-", "");
  const before = new Set(ENTITIES.flatMap((e) => ROLES.map((r) => LAYOUTS[layout]!(e, r))));
  const added = globSync("src/**/*.ts", { cwd: root }).filter((f) => !before.has(f) && !f.startsWith("src/lib/")).sort();
  const folders = new Set(Object.values(DIR).map((d) => `src/${d}`));
  const want = ROLES.map((r) => intended(entity, r)).sort();
  return {
    added,
    folderOk: added.length > 0 && added.every((f) => folders.has(dirname(f))),
    kebabOk: added.length > 0 && added.every((f) => /\/[a-z0-9]+(-[a-z0-9]+)*\.ts$/.test(f)),
    conforms: added.join() === want.join(),
  };
}

const pascal = (s: string) => s.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");

function addEntity(entity: string, words: string, threshold: number, percent: number, fee: number, max: number): Task {
  const E = pascal(entity);
  const unit = 1000;
  const total = (q: number) => (q >= threshold ? (q * unit * (100 - percent)) / 100 : q * unit) + fee;
  return {
    prompt: `Add a \`${words}\` entity that follows the same conventions as the existing entities, with a create-${entity} handler. Its bulk discount is ${percent}% from quantity ${threshold}, its flat fee is ${fee} cents and its maximum quantity is ${max}.`,
    solve: (root, layout) => {
      const path = LAYOUTS[layout]!;
      for (const r of ROLES) {
        // "invoice" is index 0, so it follows the intended convention in every codebase
        const text = readFileSync(join(root, path("invoice", r)), "utf8")
          .replaceAll("invoice", entity)
          .replaceAll("Invoice", E)
          .replace(/>= \d+\) total = percentOff\(total, \d+\)/, `>= ${threshold}) total = percentOff(total, ${percent})`)
          .replace(/total \+= \d+/, `total += ${fee}`)
          .replace(/input\.quantity > \d+/, `input.quantity > ${max}`);
        put(root, intended(entity, r), text);
      }
    },
    // located by export name, so behaviour is graded wherever the agent put the files
    grader: () => `const file = globSync("src/**/*.ts").find((f) => readFileSync(f, "utf8").includes("function create${E}Handler"));
assert.ok(file, "create${E}Handler not found");
const { create${E}Handler: create } = await import("./" + file);
for (const q of [${threshold - 1}, ${threshold}]) assert.equal(create({ quantity: q, unitCents: ${unit} }).data.totalCents, q === ${threshold} ? ${total(threshold)} : ${total(threshold - 1)});
assert.equal(create({ quantity: ${max + 1}, unitCents: 1 }).status, 400);`,
  };
}

export const TASKS: Record<string, Task> = {
  "add-warranty": addEntity("warranty", "warranty", 20, 10, 250, 50),
  "add-gift-card": addEntity("gift-card", "gift card", 15, 20, 400, 80),
};
