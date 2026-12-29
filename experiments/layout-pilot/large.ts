// A bigger, messier suite: 150 similarly named entities, rules that are partly inline and partly
// in a shared table, a shared surcharge, and dead legacy copies. As in project.ts, only paths differ
// between layouts; the mess is identical in all of them.
import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { LAYOUTS as SMALL, type Task } from "./project.ts";

const NOUNS = (
  "invoice order customer product shipment payment refund coupon cart wishlist review supplier " +
  "warehouse inventory subscription plan ticket agent campaign lead quote contract license device " +
  "booking room ledger voucher catalog vendor"
).split(" ");
const PREFIXES = ["", "purchase-", "sales-", "return-", "draft-"];
export const ENTITIES = PREFIXES.flatMap((p) => NOUNS.map((n) => p + n));
const ROLES = ["model", "validator", "repository", "service", "handler"] as const;
type Role = (typeof ROLES)[number];
const DOMAINS = ["sales", "billing", "fulfilment", "engagement", "operations"];
const noun = (e: string) => e.slice(e.indexOf("-") + 1);

export const LAYOUTS: typeof SMALL = {
  ...SMALL,
  // variants of a noun share a domain; an unknown noun (the task's new entity) lands in the first
  "deep-nested": (e, r) => `src/domains/${DOMAINS[Math.max(0, NOUNS.indexOf(noun(e))) % DOMAINS.length]}/${e}/${r}/${e}-${r}.ts`,
};

// Naming arms: all flat, identical code, only the file names differ.
type PathFn = (e: string, r: Role) => string;
const accurate: PathFn = LAYOUTS.flat!;
/** Names swapped on exactly the entities the tasks touch, as after a careless refactor. */
const SWAPS = new Map(
  [
    ["sales-coupon", "purchase-coupon"],
    ["sales-shipment", "return-shipment"],
    ["draft-invoice", "draft-voucher"],
    ...PREFIXES.map((p) => [`${p}order`, `${p}quote`] as const),
  ].flatMap(([a, b]) => [[a!, b!], [b!, a!]] as const),
);
export const NAMING: Record<string, PathFn> = {
  "names-accurate": accurate,
  "names-stale": (e, r) => accurate(SWAPS.get(e) ?? e, r),
  // every file carries another entity's name and another role
  "names-misleading": (e, r) => {
    const i = ENTITIES.indexOf(e);
    return i < 0 ? accurate(e, r) : accurate(ENTITIES[(i + 67) % ENTITIES.length]!, ROLES[(ROLES.indexOf(r) + 2) % ROLES.length]!);
  },
  "names-meaningless": (e, r) => {
    const i = ENTITIES.indexOf(e);
    return i < 0 ? accurate(e, r) : `src/mod-${((i * ROLES.length + ROLES.indexOf(r)) * 389) % 751}.ts`;
  },
};
const ALL = { ...LAYOUTS, ...NAMING };

const pascal = (s: string) => s.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
export const rules = (e: string) => {
  const i = ENTITIES.indexOf(e);
  return {
    threshold: 10 + (i % 5) * 5,
    discount: 5 + (i % 4) * 5,
    fee: 100 + (i % 23) * 7,
    max: 100 + (i % 3) * 50,
    tabled: i % 4 === 1,
    surcharged: i % 7 === 3 || e === "draft-invoice",
  };
};

function source(e: string, role: Role, path: (e: string, r: Role) => string): string {
  const E = pascal(e);
  const from = (to: string) => {
    const rel = posix.relative(posix.dirname(path(e, role)), to);
    return rel.startsWith(".") ? rel : `./${rel}`;
  };
  const imp = (names: string, r: Role) => `import ${names} from "${from(path(e, r))}";\n`;
  const { threshold, discount, fee, max, tabled, surcharged } = rules(e);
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
  if (role === "service") {
    const lib = (names: string, file: string) => `import { ${names} } from "${from(`src/lib/${file}.ts`)}";\n`;
    const t = tabled ? `PRICING["${e}"].threshold` : `${threshold}`;
    const d = tabled ? `PRICING["${e}"].discount` : `${discount}`;
    return `${imp(`type { ${E}, ${E}Input }`, "model")}${imp(`{ save${E} }`, "repository")}${lib("nextId", "ids")}${lib("percentOff", "money")}${tabled ? lib("PRICING", "pricing-rules") : ""}${surcharged ? lib("withSurcharge", "surcharge") : ""}
export function create${E}(input: ${E}Input): ${E} {
  let total = input.quantity * input.unitCents;
  if (input.quantity >= ${t}) total = percentOff(total, ${d});
  total += ${fee};
${surcharged ? "  total = withSurcharge(total);\n" : ""}  return save${E}({ id: nextId("${e}"), quantity: input.quantity, unitCents: input.unitCents, totalCents: total });
}
`;
  }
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
  const path = ALL[layout]!;
  put(root, "package.json", '{ "type": "module" }\n');
  put(root, "src/lib/ids.ts", "let n = 0;\nexport const nextId = (prefix: string) => `${prefix}-${++n}`;\n");
  put(root, "src/lib/money.ts", "export const percentOff = (cents: number, percent: number) => Math.round((cents * (100 - percent)) / 100);\n");
  put(root, "src/lib/surcharge.ts", "export const withSurcharge = (cents: number) => cents + 75;\n");
  const table = ENTITIES.filter((e) => rules(e).tabled)
    .map((e) => `  "${e}": { threshold: ${rules(e).threshold}, discount: ${rules(e).discount} },\n`)
    .join("");
  put(root, "src/lib/pricing-rules.ts", `export const PRICING = {\n${table}};\n`);
  for (const [i, e] of ENTITIES.entries()) {
    for (const r of ROLES) put(root, path(e, r), source(e, r, path));
    // dead code nothing imports, with the same function name as the live service
    if (i % 6 === 0 || e === "sales-coupon" || e === "draft-invoice")
      // under a naming arm the dead copy follows the same naming as the live file
      put(root, `src/legacy/${layout in NAMING ? posix.basename(path(e, "service")) : `${e}-service.ts`}`, `// old pricing, kept for reference\nexport function create${pascal(e)}(input: { quantity: number; unitCents: number }) {\n  let total = input.quantity * input.unitCents;\n  if (input.quantity >= ${rules(e).threshold}) total *= 0.9;\n  return { totalCents: total + ${rules(e).fee} };\n}\n`);
  }
}

const at = (l: string, e: string, r: Role) => ALL[l]!(e, r);
const load = (l: string, e: string, r: Role) => `await import("./${at(l, e, r)}")`;
/** Total for 1000-cent units. */
const total = (e: string, q: number, extra = rules(e).surcharged ? 75 : 0) => {
  const { threshold, discount, fee } = rules(e);
  return (q >= threshold ? Math.round((q * 1000 * (100 - discount)) / 100) : q * 1000) + fee + extra;
};
const ORDERS = PREFIXES.map((p) => `${p}order`);

export const TASKS: Record<string, Task> = {
  "fix-bug": {
    prompt: "Customers report that a sales coupon for exactly the bulk-discount quantity gets no discount. The discount should apply at that quantity and above. Fix it.",
    seed: (root, l) => edit(root, at(l, "sales-coupon", "service"), "input.quantity >= ", "input.quantity > "),
    solve: (root, l) => edit(root, at(l, "sales-coupon", "service"), "input.quantity > ", "input.quantity >= "),
    grader: (l) => {
      const q = rules("sales-coupon").threshold;
      return `const { createSalesCoupon } = ${load(l, "sales-coupon", "service")};
for (const [q, want] of [[${q - 1}, ${total("sales-coupon", q - 1)}], [${q}, ${total("sales-coupon", q)}]]) assert.equal(createSalesCoupon({ quantity: q, unitCents: 1000 }).totalCents, want);`;
    },
  },
  "add-field": {
    prompt: "Sales shipments need an optional `note` string, accepted by their create handler, stored on the record and returned in its data. Reject notes longer than 100 characters with status 400.",
    solve: (root, l) => {
      edit(root, at(l, "sales-shipment", "model"), "  totalCents: number;\n", "  totalCents: number;\n  note?: string;\n");
      edit(root, at(l, "sales-shipment", "model"), "unitCents: number };", "unitCents: number; note?: string };");
      edit(root, at(l, "sales-shipment", "validator"), "  return errors;", '  if ((input.note?.length ?? 0) > 100) errors.push("note too long");\n  return errors;');
      edit(root, at(l, "sales-shipment", "service"), "totalCents: total }", "totalCents: total, note: input.note }");
    },
    grader: (l) => `const { createSalesShipmentHandler: create } = ${load(l, "sales-shipment", "handler")};
const ok = create({ quantity: 1, unitCents: 1, note: "x".repeat(100) });
assert.equal(ok.status, 201);
assert.equal(ok.data.note, "x".repeat(100));
assert.equal(create({ quantity: 1, unitCents: 1, note: "x".repeat(101) }).status, 400);`,
  },
  "change-limit": {
    prompt: "Raise the maximum allowed quantity to 500 for every kind of order: plain, purchase, sales, return and draft. Leave every other limit as it is.",
    solve: (root, l) => {
      for (const e of ORDERS) edit(root, at(l, e, "validator"), `input.quantity > ${rules(e).max}`, "input.quantity > 500");
    },
    grader: (l) => `for (const [file, name, max] of ${JSON.stringify(
      [...ORDERS, "invoice", "sales-refund"].map((e) => [`./${at(l, e, "validator")}`, `validate${pascal(e)}`, ORDERS.includes(e) ? 500 : rules(e).max]),
    )}) {
  const validate = (await import(file))[name];
  assert.deepEqual(validate({ quantity: max, unitCents: 1 }), [], name);
  assert.equal(validate({ quantity: max + 1, unitCents: 1 }).length, 1, name);
}`,
  },
  "trace-charge": {
    prompt: "Creating a draft invoice charges more than quantity, unit price, bulk discount and flat fee explain. Remove the extra charge for draft invoices only; any other record that has it keeps it.",
    solve: (root, l) => edit(root, at(l, "draft-invoice", "service"), "  total = withSurcharge(total);\n", ""),
    grader: (l) => `const { createDraftInvoice } = ${load(l, "draft-invoice", "service")};
const { createProduct } = ${load(l, "product", "service")};
assert.equal(createDraftInvoice({ quantity: 1, unitCents: 1000 }).totalCents, ${total("draft-invoice", 1, 0)});
assert.equal(createProduct({ quantity: 1, unitCents: 1000 }).totalCents, ${total("product", 1)});`,
  },
  "add-entity": {
    prompt: "Add a `warranty` entity that follows the same conventions as the existing entities, with a create-warranty handler. Its bulk discount is 10% from quantity 20, its flat fee is 250 cents and its maximum quantity is 50.",
    solve: (root, l) => {
      const v = rules("catalog"); // an entity with inline rules and no surcharge
      for (const r of ROLES) {
        let source = readFileSync(join(root, at(l, "catalog", r)), "utf8");
        // point sibling imports at the new files even when their names say nothing about the entity
        for (const s of ROLES) source = source.replaceAll(`"./${posix.basename(at(l, "catalog", s))}"`, `"./@${s}@"`);
        let text = source
          .replaceAll("catalog", "warranty").replaceAll("Catalog", "Warranty")
          .replace(`>= ${v.threshold}`, ">= 20").replace(`percentOff(total, ${v.discount})`, "percentOff(total, 10)")
          .replace(`total += ${v.fee}`, "total += 250").replace(`input.quantity > ${v.max}`, "input.quantity > 50");
        for (const s of ROLES) text = text.replaceAll(`@${s}@`, posix.basename(at(l, "warranty", s)));
        put(root, at(l, "warranty", r), text);
      }
    },
    grader: () => `const file = globSync("src/**/*.ts").find((f) => readFileSync(f, "utf8").includes("function createWarrantyHandler"));
assert.ok(file, "createWarrantyHandler not found");
const { createWarrantyHandler } = await import("./" + file);
assert.equal(createWarrantyHandler({ quantity: 20, unitCents: 1000 }).data.totalCents, 18250);
assert.equal(createWarrantyHandler({ quantity: 19, unitCents: 1000 }).data.totalCents, 19250);
assert.equal(createWarrantyHandler({ quantity: 51, unitCents: 1 }).status, 400);`,
  },
};

export function placedByConvention(root: string, layout: string): boolean {
  // deep-nested may choose any domain folder for a new entity
  const norm = (p: string) => p.replace(/^src\/domains\/[^/]+\//, "src/domains/*/");
  const have = new Set(globSync("src/**/*.ts", { cwd: root }).map(norm));
  return ROLES.every((r) => have.has(norm(at(layout, "warranty", r))));
}
