#!/usr/bin/env node
// Writes RESULTS.md from every run in runs/: a score table, then each miss with the question,
// the tool BetaNYC's eval names, and the tools the model called.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, listRuns, loadServers, loadSnapshots, loadCorrections } from "../src/config.mjs";
import { SEP, grade } from "../src/prompt.mjs";

// Every run is graded again here from the tools it called, against today's corrections.json, so a
// correction applies to old runs too. A run stops when the model calls an accepted tool, so the
// calls it recorded are enough to grade it.
const accepts = new Map(loadSnapshots().flatMap((s) => s.questions.map((q) => [`${s.id}/${q.id}`, q])));
const regrade = (r) => {
  if (r.result === "error") return r;
  const q = accepts.get(`${r.server}/${r.id}`);
  const path = r.path ?? (r.picked ? [{ tool: r.picked }] : []);
  const g = (tool) => grade({ expectedServer: r.server, expected: q.accept, picked: tool, prefix: true });
  const first = g(path[0]?.tool ?? null);
  const reached = path.some((p) => g(p.tool) === "right");
  return {
    ...r,
    path,
    first,
    result: first === "right" ? "right" : reached ? "right_after_setup" : first,
    expected: q.accept.map((t) => `${r.server}${SEP}${t}`).join(" or "),
    corrected: q.corrected,
  };
};
const runs = listRuns().map((f) => {
  const lines = readFileSync(join(ROOT, "runs", f), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const meta = { turns: 1, instructions: false, ...lines[0]._run };
  const rows = lines.slice(1).filter((r) => !accepts.get(`${r.server}/${r.id}`)?.excluded);
  return { file: f, meta, rows: rows.map(regrade) };
});
if (!runs.length) {
  console.error("No runs yet. Run: npm run eval -- --help");
  process.exit(1);
}

const servers = loadServers();
const ok = (r) => r.result !== "error";
const pct = (n, d) => (d ? `${n}/${d} (${Math.round((100 * n) / d)}%)` : "-");
const modeName = (m) => (m.mode === "all" ? "all servers" : "one server");
const cell = (rows, r) => {
  const graded = rows.filter(ok);
  const first = graded.filter((x) => x.first === "right").length;
  if (r.meta.turns === 1) return pct(first, graded.length);
  const within = graded.filter((x) => x.result === "right" || x.result === "right_after_setup").length;
  return `${pct(first, graded.length)} / ${pct(within, graded.length)}`;
};
const colName = (r) => `${r.meta.label}, ${modeName(r.meta)}` + (r.meta.turns > 1 ? `<br>first call / within ${r.meta.turns} turns` : "<br>first call");

const out = [
  "# Results",
  "",
  "Right = the model called the tool BetaNYC's own eval names for that question (or one this eval also accepts, marked *), on that question's server.",
  "",
  "- **First call**: the model's first tool call was the right one.",
  "- **Within N turns**: the model may first call other tools (look up a station ID, check which version of the law is loaded); the real server answers them, and the model goes on. Right if it reaches the expected tool within N model turns.",
  "- **One server**: the model sees only the server the question was written for. **All servers**: it sees all eight at once.",
  `- For ${[...loadCorrections().values()].filter((c) => c.accept).length} questions this eval also accepts a tool BetaNYC's eval does not name, marked * below; ${[...loadCorrections().values()].filter((c) => c.exclude).length} question is left out of the score. Each is explained in [Corrections](#corrections).`,
  "",
  `| Server | ${runs.map(colName).join(" | ")} |`,
  `|---|${runs.map(() => "---").join("|")}|`,
];
for (const s of servers) {
  const cells = runs.map((r) => cell(r.rows.filter((x) => x.server === s.id), r));
  if (cells.some((c) => c !== "-")) out.push(`| [${s.id}](https://github.com/${s.repo}) | ${cells.join(" | ")} |`);
}
out.push(`| **All** | ${runs.map((r) => `**${cell(r.rows, r)}**`).join(" | ")} |`, "");

const esc = (t) => String(t).replace(/\|/g, "\\|").replace(/\n/g, " ");
for (const r of runs) {
  out.push(`## ${r.meta.label}, ${modeName(r.meta)}`, "", `Run \`${r.file}\` on ${r.meta.date}, ${r.meta.backend} backend, model \`${r.meta.model}\`, up to ${r.meta.turns} turn(s).`, "");
  if (!r.meta.instructions) out.push("This run predates a fix: the servers' own instructions were not in the system prompt, only their tool descriptions. Clients differ here (some pass server instructions to the model, some do not), but later runs include them, so compare with care.", "");
  const other = r.rows.filter((x) => x.path.some((p) => p.tool && p.tool.split(SEP)[0] !== x.server));
  if (r.meta.mode === "all") {
    out.push(`Questions where the model called a tool on a different server than the question's: **${other.length}**.`, "");
  }
  const shown = r.rows.filter((x) => x.result !== "right");
  if (!shown.length) {
    out.push("Every question right on the first call.", "");
    continue;
  }
  out.push("| Question | Expected | Called | Result |", "|---|---|---|---|");
  for (const m of shown) {
    const called = m.result === "error" ? `error: ${esc(m.error.slice(0, 80))}` : m.path.length ? m.path.map((p) => `\`${p.tool}\``).join(" → ") : "(no tool)";
    out.push(`| ${m.server} ${m.id}${m.corrected ? "*" : ""}: ${esc(m.q)} | \`${m.expected}\` | ${called} | ${m.result.replaceAll("_", " ")} |`);
  }
  out.push("");
}

out.push("## Corrections", "", "BetaNYC's evals were written to check each server's answers to scripted calls, not which tool an assistant picks. So in a few questions the scripted call already holds the answer (the section number, say). For these, this eval accepts the tool an assistant would have to use. Full entries, with what was checked and when: [corrections.json](corrections.json).", "", "| Question | BetaNYC's expected tool | Also accepted | Why |", "|---|---|---|---|");
for (const c of [...loadCorrections().values()].filter((c) => c.accept)) {
  out.push(`| ${c.server} ${c.id}: ${esc(c.q)} | \`${c.was}\` | ${c.accept.filter((t) => t !== c.was).map((t) => `\`${t}\``).join(", ")} | ${esc(c.reason)} |`);
}
out.push("");
const excluded = [...loadCorrections().values()].filter((c) => c.exclude);
if (excluded.length) {
  out.push("Left out of the score:", "", "| Question | Why |", "|---|---|");
  for (const c of excluded) out.push(`| ${c.server} ${c.id}: ${esc(c.q)} | ${esc(c.reason)} |`);
  out.push("");
}
out.push("Every other question was read against the server's tool descriptions on 2026-12-13 and kept as BetaNYC wrote it. The ones that looked doubtful and were checked are listed under `kept_after_review` in corrections.json.", "");
writeFileSync(join(ROOT, "RESULTS.md"), out.join("\n"));
console.log(`RESULTS.md: ${runs.length} run(s)`);
