#!/usr/bin/env node
// Regrade recorded paths with the current labels. The publication uses an explicit
// run list so a new local eval cannot silently change a dated figure.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { ROOT, listRuns, loadSnapshots, loadCorrections } from "../src/config.mjs";
import { SEP } from "../src/prompt.mjs";
import { regrade } from "../src/results.mjs";

const { values } = parseArgs({ options: { published: { type: "boolean" }, "include-legacy": { type: "boolean" }, json: { type: "boolean" } } });
const servers = loadSnapshots();
const questions = new Map(servers.flatMap((s) => s.questions.map((q) => [`${s.id}/${q.id}`, q])));
// Keep README links to run numbers stable when reporting additional local runs.
const published = JSON.parse(readFileSync(join(ROOT, "scripts/publication.json"), "utf8"));
const files = values.published ? published : [...new Set([...published, ...listRuns()])];
const runs = files.map((file) => {
  const lines = readFileSync(join(ROOT, "runs", file), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const meta = { turns: 1, instructions: false, ...lines[0]._run };
  if (!meta.instructions && !published.includes(file) && !values["include-legacy"]) return null;
  const rows = [];
  for (const row of lines.slice(1)) {
    const q = questions.get(`${row.server}/${row.id}`);
    if (!q) throw new Error(`${file}: unknown question ${row.server} ${row.id}`);
    if (!q.excluded) rows.push(regrade(row, q));
  }
  return { file, meta, rows };
}).filter(Boolean);
if (!runs.length) throw new Error("No runs yet. Run npm run eval first.");
if (values.json) {
  const catalog = servers.map(({ id, tools, questions }) => ({ id, tools: tools.length, questions }));
  process.stdout.write(JSON.stringify({ catalog, runs }));
} else {
  writeFileSync(join(ROOT, "RESULTS.md"), markdown());
  console.log(`RESULTS.md: ${runs.length} run(s)`);
}

function markdown() {
  const esc = (t) => String(t).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const pct = (n, d) => d ? `${n}/${d} (${(100 * n / d).toFixed(1)}%)` : "-";
  const mode = (r) => r.meta.mode === "one" ? "One" : "All";
  const score = (rows, turn = Infinity) => {
    const graded = rows.filter((x) => x.result !== "error");
    return pct(graded.filter((x) => turn === 0 ? x.first === "right" : x.matchTurn != null && x.matchTurn <= turn).length, graded.length);
  };
  const changes = [...loadCorrections().values()];
  const excluded = changes.filter((c) => c.exclude);
  const out = [
    "# Tool choice by run",
    "",
    "[Overview](README.md) · [Research report](output/pdf/tool-choice-study.pdf) · [Label review](#corrections)",
    "",
    "A match requires an accepted tool name on the expected server. One reply can list several calls. The first reply column counts a match anywhere in that reply. The final column of scores includes later turns. We don’t grade arguments or answers.",
    "",
    "Each row links to the calls behind the score. One-server runs show only the relevant server. All-server runs show the full catalog. The instructions column records whether the prompt included server instructions. Errors are excluded from denominators.",
    "",
    "| Run | Model | Servers | Instructions | First call | First reply | By limit | Errors |",
    "|---|---|---|---|---:|---:|---:|---:|",
  ];
  for (const [i, r] of runs.entries()) {
    const replies = r.meta.turns > 1 || r.meta.instructions;
    const within = r.meta.turns > 1 ? `${score(r.rows)} in ${r.meta.turns} turns` : "—";
    out.push(`| [${i+1}](#run-${i+1}) | \`${esc(r.meta.label)}\` | ${mode(r)} | ${r.meta.instructions ? "Yes" : "No"} | ${score(r.rows, 0)} | ${replies ? score(r.rows, 1) : "—"} | ${within} | ${r.rows.filter((x) => x.result === "error").length} |`);
  }
  for (const [i, r] of runs.entries()) {
    for (const retry of r.meta.retried ?? []) {
      out.push("", `**Run ${i+1} retry.** We retried ${retry.questions} failed requests on ${retry.date}. The table counts each question once, using the latest result.`);
    }
    const errors = r.rows.filter((x) => x.result === "error");
    if (errors.length) out.push("", `**Run ${i+1} coverage.** ${errors.length} requests failed across ${[...new Set(errors.map(x => x.server))].join(", ")}. These questions have no score. Compare runs on shared questions only.`);
  }
  out.push("", "## Scores by server", "",
    "Read paired cells as **first call → within the turn limit**. Each question has equal weight in the overall scores.",
    "", `| Server | ${runs.map((_, i) => `Run ${i+1}`).join(" | ")} |`,
    `|---|${runs.map(() => "---").join("|")}|`);
  for (const s of servers) {
    const cells = runs.map((r) => {
      const rows = r.rows.filter((x) => x.server === s.id);
      if (!rows.length) return "-";
      if (rows.every((x) => x.result === "error")) return "No data";
      return score(rows, 0) + (r.meta.turns > 1 ? ` → ${score(rows)}` : "");
    });
    if (cells.some((c) => c !== "-")) out.push(`| [${s.id}](https://github.com/${s.repo}) | ${cells.join(" | ")} |`);
  }
  out.push("", "## Calls to inspect", "",
    "These tables show every first-call miss and request error. A plus sign joins calls in one reply. An arrow separates turns. An asterisk marks a question with an additional accepted tool.", "");
  for (const [i, r] of runs.entries()) {
    out.push(`### Run ${i+1}`, "", `**${esc(r.meta.label)}** · ${mode(r)} server${r.meta.mode === "all" ? "s" : ""} · ${r.meta.turns} turn${r.meta.turns === 1 ? "" : "s"} · ${r.meta.backend} · [${r.meta.date} log](runs/${r.file})`, "");
    if (r.meta.mode === "all") {
      const other = r.rows.filter((x) => x.path.some((p) => p.tool && p.tool.split(SEP)[0] !== x.server));
      out.push(`Calls crossed to another server on **${other.length}** questions. A different tool name still counts as a wrong tool, even on another server.`, "");
    }
    const shown = r.rows.filter((x) => x.result !== "right");
    if (!shown.length) {
      out.push(r.rows.length ? "Every question matched on the first call." : "No scored questions.", "");
      continue;
    }
    out.push("| Question | Accepted | Called | Outcome |", "|---|---|---|---|");
    for (const m of shown) {
      const path = m.path.map((p, j) => {
        const sep = !j ? "" : p.turn === m.path[j-1].turn ? " + " : " → ";
        return sep + `\`${esc(p.tool)}\``;
      }).join("");
      const called = m.result === "error" ? esc(m.error.slice(0, 80)) : path || "(no tool)";
      const outcome = m.matchTurn === 1 ? "same reply" : m.matchTurn ? `turn ${m.matchTurn}` : m.result.replaceAll("_", " ");
      out.push(`| ${m.server} ${m.id}${m.corrected ? "\\*" : ""} · ${esc(m.q)} | \`${m.expected}\` | ${called} | ${outcome} |`);
    }
    out.push("");
  }
  out.push("## Corrections", "",
    `BetaNYC tests scripted calls. An assistant may need to search for information the script already supplies. We accept an additional tool on ${changes.filter((c) => c.accept).length} questions and exclude ${excluded.length}. [Review the evidence](corrections.json).`,
    "", "| Question | BetaNYC's expected tool | Also accepted | Why |", "|---|---|---|---|");
  for (const c of changes.filter((c) => c.accept)) {
    out.push(`| ${c.server} ${c.id}: ${esc(c.q)} | \`${c.was}\` | ${c.accept.filter((t) => t !== c.was).map((t) => `\`${t}\``).join(", ")} | ${esc(c.reason)} |`);
  }
  out.push("");
  if (excluded.length) {
    out.push("### Excluded questions", "", "| Question | Why |", "|---|---|");
    for (const c of excluded) out.push(`| ${c.server} ${c.id}: ${esc(c.q)} | ${esc(c.reason)} |`);
    out.push("");
  }
  out.push("Every other question was read against the server's tool descriptions on 2026-12-13 and kept as BetaNYC wrote it. The ones that looked doubtful and were checked are listed under `kept_after_review` in corrections.json.", "");
  return out.join("\n");
}
