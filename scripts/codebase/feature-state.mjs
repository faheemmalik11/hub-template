import { execFileSync } from "node:child_process";

const databaseUrl = process.argv[2];
const showAll = process.argv.includes("--all");

if (!databaseUrl || databaseUrl.startsWith("--")) {
  console.error("Usage: node scripts/codebase/feature-state.mjs <database-url> [--all]");
  process.exit(1);
}

const QUERY = `
  select p.key, p.kind, p.default_enabled, f.enabled
  from public.permissions p
  left join public.feature_settings f on f.feature_key = p.key
  where p.kind in ('module', 'page', 'section', 'action')
  order by p.sort_order, p.key`;

const output = execFileSync("psql", [databaseUrl, "-At", "-F", "|", "-c", QUERY], {
  encoding: "utf8",
  env: { ...process.env, PGOPTIONS: "-c default_transaction_read_only=on" },
});

const rows = output
  .trim()
  .split("\n")
  .map((line) => {
    const [key, kind, defaultEnabled, chosen] = line.split("|");
    const isDefaultOn = defaultEnabled === "t";
    const isOn = chosen === "" ? isDefaultOn : chosen === "t";
    return { key, kind, isDefaultOn, isOn, isChosen: chosen !== "" };
  });

const changed = rows.filter((row) => row.isOn !== row.isDefaultOn);
const shown = showAll ? rows : changed;

console.log(
  `${rows.length} switches, ${rows.filter((row) => row.isOn).length} on here, ${changed.length} different from the default`,
);
for (const row of shown) {
  const here = row.isOn ? "on " : "OFF";
  const marker = row.isOn === row.isDefaultOn ? "  " : "* ";
  console.log(`${marker}${here}  ${row.kind.padEnd(7)} ${row.key}`);
}
const isOn = (key) => rows.find((row) => row.key === key)?.isOn ?? false;
const paymentFilePractice = isOn("page.payment_file") && isOn("payments.write");
const practices = [
  "Process an invoice",
  "When does the system stop?",
  ...(paymentFilePractice ? ["Payment file"] : []),
  ...(!paymentFilePractice && isOn("page.commission_deals") && isOn("deals.submit")
    ? ["Record a sale and its commission"]
    : []),
];
console.log(`\nPractices this hub can offer: ${practices.join(", ")}`);
if (!showAll) console.log("\n(* = differs from the default. Use --all to list every switch.)");
