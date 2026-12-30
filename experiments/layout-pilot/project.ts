// Synthetic codebase rendered in several layouts, plus the tasks and graders.
// The code is identical across layouts; only paths (and the imports that follow) differ.
import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";

export const ENTITIES = (
  "invoice order customer product shipment payment refund coupon cart wishlist review supplier " +
  "warehouse inventory subscription plan ticket agent campaign lead quote contract license device " +
  "booking room ledger voucher catalog vendor"
).split(" ");
const ROLES = ["model", "validator", "repository", "service", "handler"] as const;
type Role = (typeof ROLES)[number];
const DOMAINS = ["sales", "billing", "fulfilment", "engagement", "operations"];
const PLURAL: Record<Role, string> = { model: "models", validator: "validators", repository: "repositories", service: "services", handler: "handlers" };

export const LAYOUTS: Record<string, (e: string, r: Role) => string> = {
  flat: (e, r) => `src/${e}-${r}.ts`,
  "by-type": (e, r) => `src/${PLURAL[r]}/${e}-${r}.ts`,
  "by-feature": (e, r) => `src/${e}/${e}-${r}.ts`,
  "deep-nested": (e, r) => `src/domains/${DOMAINS[ENTITIES.indexOf(e) % DOMAINS.length] ?? "sales"}/${e}/${r}/${e}-${r}.ts`,
  // same tree as by-feature, but basenames repeat: isolates the effect of naming
  "by-feature-short-names": (e, r) => `src/${e}/${r}.ts`,
};

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export const rules = (e: string) => {
  const i = ENTITIES.indexOf(e);
  return { threshold: 10 + (i % 5) * 5, discount: 5 + (i % 4) * 5, fee: 100 + i * 7, max: 100 + (i % 3) * 50 };
};

export function source(e: string, role: Role, path: (e: string, r: Role) => string): string {
  const E = cap(e);
  const from = (to: string) => {
    const rel = posix.relative(posix.dirname(path(e, role)), to);
    return rel.startsWith(".") ? rel : `./${rel}`;
  };
  const imp = (names: string, r: Role) => `import ${names} from "${from(path(e, r))}";\n`;
  const { threshold, discount, fee, max } = rules(e);
  if (role === "model")
    return `export type ${E} = {\n  id: string;\n  quantity: number;\n  unitCents: number;\n  totalCents: number;\n};\nexport type ${E}Input = { quantity: number; unitCents: number };\n`;
  if (role === "validator")
    return `${imp(`type { ${E}Input }`, "model")}
export function validate${E}(input: ${E}Input): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(input.quantity) || input.quantity < 1) errors.push("quantity must be a positive integer");
  if (input.quantity > ${max}) errors.push("quantity too large");
  if (input.unitCents < 0) errors.push("unitCents must not be negative");
  return errors;
}
`;
  if (role === "repository")
    return `${imp(`type { ${E} }`, "model")}
const rows = new Map<string, ${E}>();
export function save${E}(row: ${E}): ${E} {
  rows.set(row.id, row);
  return row;
}
export function find${E}(id: string): ${E} | undefined {
  return rows.get(id);
}
`;
  if (role === "service")
    return `${imp(`type { ${E}, ${E}Input }`, "model")}${imp(`{ save${E} }`, "repository")}import { nextId } from "${from("src/lib/ids.ts")}";
import { percentOff } from "${from("src/lib/money.ts")}";

export function create${E}(input: ${E}Input): ${E} {
  let total = input.quantity * input.unitCents;
  if (input.quantity >= ${threshold}) total = percentOff(total, ${discount});
  total += ${fee};
  return save${E}({ id: nextId("${e}"), quantity: input.quantity, unitCents: input.unitCents, totalCents: total });
}
`;
  return `${imp(`type { ${E}Input }`, "model")}${imp(`{ validate${E} }`, "validator")}${imp(`{ create${E} }`, "service")}
export function create${E}Handler(body: ${E}Input) {
  const errors = validate${E}(body);
  if (errors.length) return { status: 400, errors };
  return { status: 201, data: create${E}(body) };
}
`;
}

function put(root: string, file: string, text: string) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

function edit(root: string, file: string, from: string, to: string) {
  const text = readFileSync(join(root, file), "utf8");
  if (!text.includes(from)) throw new Error(`${file}: expected ${from}`);
  writeFileSync(join(root, file), text.replace(from, to));
}

export function render(root: string, layout: string) {
  const path = LAYOUTS[layout]!;
  put(root, "package.json", '{ "type": "module" }\n');
  put(root, "src/lib/ids.ts", "let n = 0;\nexport const nextId = (prefix: string) => `${prefix}-${++n}`;\n");
  put(root, "src/lib/money.ts", "export const percentOff = (cents: number, percent: number) => Math.round((cents * (100 - percent)) / 100);\n");
  for (const e of ENTITIES) for (const r of ROLES) put(root, path(e, r), source(e, r, path));
}

export type Task = {
  prompt: string;
  seed?: (root: string, layout: string) => void; // introduces the defect to be fixed
  solve: (root: string, layout: string) => void; // reference solution, used to verify the grader
  grader: (layout: string) => string; // ES module body run inside the finished project
};

const at = (layout: string, e: string, r: Role) => LAYOUTS[layout]!(e, r);
const load = (layout: string, e: string, r: Role) => `await import("./${at(layout, e, r)}")`;
const total = (e: string, q: number) => {
  const { threshold, discount, fee } = rules(e);
  return (q >= threshold ? Math.round((q * 1000 * (100 - discount)) / 100) : q * 1000) + fee;
};

export const TASKS: Record<string, Task> = {
  "fix-bug": {
    prompt: "Customers report that a coupon order for exactly the bulk-discount quantity gets no discount. The discount should apply at that quantity and above. Fix it.",
    seed: (root, l) => edit(root, at(l, "coupon", "service"), "input.quantity >= ", "input.quantity > "),
    solve: (root, l) => edit(root, at(l, "coupon", "service"), "input.quantity > ", "input.quantity >= "),
    grader: (l) => {
      const q = rules("coupon").threshold;
      return `const { createCoupon } = ${load(l, "coupon", "service")};
for (const [q, want] of [[${q - 1}, ${total("coupon", q - 1)}], [${q}, ${total("coupon", q)}]]) assert.equal(createCoupon({ quantity: q, unitCents: 1000 }).totalCents, want);`;
    },
  },
  "add-field": {
    prompt: "Shipments need an optional `note` string, accepted by the create-shipment handler, stored on the shipment and returned in its data. Reject notes longer than 100 characters with status 400.",
    solve: (root, l) => {
      edit(root, at(l, "shipment", "model"), "  totalCents: number;\n", "  totalCents: number;\n  note?: string;\n");
      edit(root, at(l, "shipment", "model"), "unitCents: number };", "unitCents: number; note?: string };");
      edit(root, at(l, "shipment", "validator"), "  return errors;", '  if ((input.note?.length ?? 0) > 100) errors.push("note too long");\n  return errors;');
      edit(root, at(l, "shipment", "service"), "totalCents: total }", "totalCents: total, note: input.note }");
    },
    grader: (l) => `const { createShipmentHandler } = ${load(l, "shipment", "handler")};
const ok = createShipmentHandler({ quantity: 1, unitCents: 1, note: "x".repeat(100) });
assert.equal(ok.status, 201);
assert.equal(ok.data.note, "x".repeat(100));
assert.equal(createShipmentHandler({ quantity: 1, unitCents: 1, note: "x".repeat(101) }).status, 400);`,
  },
  "change-limit": {
    prompt: "Raise the maximum allowed quantity to 500 for invoices, orders and payments. Leave every other limit as it is.",
    solve: (root, l) => {
      for (const e of ["invoice", "order", "payment"]) edit(root, at(l, e, "validator"), `input.quantity > ${rules(e).max}`, "input.quantity > 500");
    },
    grader: (l) => `for (const [file, name, max] of ${JSON.stringify(
      ["invoice", "order", "payment", "refund"].map((e) => [`./${at(l, e, "validator")}`, `validate${cap(e)}`, e === "refund" ? rules(e).max : 500]),
    )}) {
  const validate = (await import(file))[name];
  assert.deepEqual(validate({ quantity: max, unitCents: 1 }), [], name);
  assert.equal(validate({ quantity: max + 1, unitCents: 1 }).length, 1, name);
}`,
  },
  "add-entity": {
    prompt: "Add a `warranty` entity that follows the same conventions as the existing entities, with a create-warranty handler. Its bulk discount is 10% from quantity 20, its flat fee is 250 cents and its maximum quantity is 50.",
    solve: (root, l) => {
      const path = LAYOUTS[l]!;
      // "warranty" is not in ENTITIES, so copy an existing one and rename it
      for (const r of ROLES) {
        let text = readFileSync(join(root, path("vendor", r)), "utf8").replaceAll("vendor", "warranty").replaceAll("Vendor", "Warranty");
        const v = rules("vendor");
        text = text
          .replace(`>= ${v.threshold}`, ">= 20").replace(`percentOff(total, ${v.discount})`, "percentOff(total, 10)")
          .replace(`total += ${v.fee}`, "total += 250").replace(`input.quantity > ${v.max}`, "input.quantity > 50");
        const target = path("vendor", r).replaceAll("vendor", "warranty");
        put(root, target, text);
      }
    },
    // located by export name, so behaviour is graded even if the agent places it oddly
    grader: () => `const file = globSync("src/**/*.ts").find((f) => readFileSync(f, "utf8").includes("function createWarrantyHandler"));
assert.ok(file, "createWarrantyHandler not found");
const { createWarrantyHandler } = await import("./" + file);
assert.equal(createWarrantyHandler({ quantity: 20, unitCents: 1000 }).data.totalCents, 18250);
assert.equal(createWarrantyHandler({ quantity: 19, unitCents: 1000 }).data.totalCents, 19250);
assert.equal(createWarrantyHandler({ quantity: 51, unitCents: 1 }).status, 400);`,
  },
};

export const graderScript = (task: Task, layout: string) =>
  `import assert from "node:assert/strict";\nimport { globSync, readFileSync } from "node:fs";\n${task.grader(layout)}\n`;

/** For add-entity: did the new files land where the layout puts them? */
export function placedByConvention(root: string, layout: string): boolean {
  const want = ROLES.map((r) => LAYOUTS[layout]!("vendor", r).replaceAll("vendor", "warranty"));
  const have = new Set(globSync("src/**/*.ts", { cwd: root }));
  // deep-nested may choose any domain folder for a new entity
  const norm = (p: string) => p.replace(/^src\/domains\/[^/]+\//, "src/domains/*/");
  const haveNorm = new Set([...have].map(norm));
  return want.every((p) => haveNorm.has(norm(p)));
}
