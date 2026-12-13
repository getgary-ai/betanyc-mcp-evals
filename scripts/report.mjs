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
    "A match means the assistant called an accepted tool on the question’s own server. Tool names carry a server prefix, such as `charter__search`. A call to another server, or a name without its prefix, is a miss. One reply can request several tools: **first call** checks only the first one, **first reply** checks all of them, and the last column adds the replies after the runner returned tool results. We don’t grade arguments or answers.",
    "",
    "In one-server runs the assistant saw only the question’s own server. In all-server runs it saw all eight servers, 134 tools. Each run number links to the calls behind its score. Questions whose request failed are left out of the denominators.",
    "",
  ];
  const legacy = runs.some((r) => !r.meta.instructions);
  out.push(`| Run | Model | Servers |${legacy ? " Server instructions |" : ""} First call | First reply | Within turn limit | Failed requests |`,
    `|---|---|---|${legacy ? "---|" : ""}---:|---:|---:|---:|`);
  for (const [i, r] of runs.entries()) {
    const replies = r.meta.turns > 1 || r.meta.instructions;
    const within = r.meta.turns > 1 ? `${score(r.rows)} in ${r.meta.turns} turns` : "—";
    out.push(`| [${i+1}](#run-${i+1}) | \`${esc(r.meta.label)}\` | ${mode(r)} |${legacy ? ` ${r.meta.instructions ? "Yes" : "No"} |` : ""} ${score(r.rows, 0)} | ${replies ? score(r.rows, 1) : "—"} | ${within} | ${r.rows.filter((x) => x.result === "error").length} |`);
  }
  if (legacy) out.push("", "Runs without server instructions were made before a bug fix: the runner left each server’s own instructions out of the prompt. They are kept for the record and are not part of the published study.");
  for (const [i, r] of runs.entries()) {
    for (const retry of r.meta.retried ?? []) {
      out.push("", `**Run ${i+1} retry.** ${retry.questions} questions failed with network errors before the model answered. We reran just those questions on ${retry.date}, with the same settings, and the table uses the rerun.`);
    }
    const errors = r.rows.filter((x) => x.result === "error");
    if (errors.length) out.push("", `**Run ${i+1} coverage.** ${errors.length} requests failed across ${[...new Set(errors.map(x => x.server))].join(", ")}. These questions have no score. Compare runs on shared questions only.`);
  }
  out.push("", "## Scores by server", "",
    "Each cell gives the first-call score, then the score within the turn limit. Every question has equal weight in the totals.",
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
      out.push(`On **${other.length}** questions the assistant called at least one tool on another server. Those calls never count as a match, even when the other server has a tool with the same name.`, "");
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
    `BetaNYC’s own tests run a fixed script of tool calls against each server, and we use the first tool in each script as the expected answer. Sometimes the script passes a value, such as a Charter section number, that an assistant starting from the question alone would first have to look up. We accept an additional tool on ${changes.filter((c) => c.accept).length} questions and exclude ${excluded.length}. [Review the evidence](corrections.json).`,
    "", "| Question | Tool in BetaNYC’s script | Also accepted | Why |", "|---|---|---|---|");
  const order = new Map(servers.map((s, i) => [s.id, i]));
  const sorted = changes.filter((c) => c.accept).sort((a, b) => order.get(a.server) - order.get(b.server) || a.id.localeCompare(b.id));
  for (const c of sorted) {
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
