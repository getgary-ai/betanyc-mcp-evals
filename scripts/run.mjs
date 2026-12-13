#!/usr/bin/env node
// Asks a model each question in questions/ and records which tools it calls.
//
//   node scripts/run.mjs --backend anthropic --model claude-sonnet-5-5
//   node scripts/run.mjs --backend openai --base https://api.openai.com/v1 --model gpt-6.2
//
// Options:
//   --mode one|all     one: the model sees only the server the question was written for (default)
//                      all: the model sees every server at once, as a person with all of them installed would
//   --turns <n>        model turns per question (default 3). When the model first calls another tool
//                      (to look up a station id, say), the real server runs it and the model goes on.
//                      --turns 1 grades the first call only and runs no tool.
//   --server <id>      only this server's questions
//   --limit <n>        only the first n questions of each server
//   --workers <n>      questions at once (default 2)
//   --label <name>     name for the run in the results (default: the model)
//   --model-name <n>   the model name recorded in the run file and results, when the name the endpoint
//                      serves it under should not be published (default: --model)
//   --base, --key-env  for the openai backend: the endpoint and the environment variable holding its key
//   --extra '<json>'   extra fields for the openai backend's request body
//   --dry-run          print what would be sent and how big it is, send nothing
//   --retry-errors <f> rerun only the questions that ended in an error in runs/<f> (a dropped connection,
//                      say) and put the new answers in that same file, in place of the errors.
//                      Give the same backend, model, mode and turns as the original run.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { ROOT, loadSnapshots } from "../src/config.mjs";
import { anthropicBackend, openaiBackend } from "../src/backends.mjs";
import { toolsFor, systemFor, SEP } from "../src/prompt.mjs";
import { playQuestion } from "../src/episode.mjs";
import { ServerPool } from "../src/servers.mjs";

const { values: o } = parseArgs({
  options: {
    backend: { type: "string", default: "anthropic" },
    model: { type: "string" },
    mode: { type: "string", default: "one" },
    turns: { type: "string", default: "3" },
    server: { type: "string" },
    limit: { type: "string" },
    workers: { type: "string", default: "2" },
    label: { type: "string" },
    "model-name": { type: "string" },
    base: { type: "string" },
    "key-env": { type: "string" },
    extra: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    "retry-errors": { type: "string" },
  },
});

if (!["one", "all"].includes(o.mode)) throw new Error("--mode is one or all");
const turns = Math.max(1, Number(o.turns));
const servers = loadSnapshots();
if (!servers.length) throw new Error("No snapshots. Run: npm run fetch");
const today = new Date().toISOString().slice(0, 10);

let jobs = servers
  .filter((s) => !o.server || s.id === o.server)
  .flatMap((s) => s.questions.filter((q) => !q.excluded).slice(0, o.limit ? Number(o.limit) : undefined).map((q) => ({ server: s, q })));

// --retry-errors: the original run's lines, and only its errored questions as jobs.
let retry = null;
if (o["retry-errors"]) {
  const path = join(ROOT, "runs", o["retry-errors"].replace(/^runs\//, ""));
  const lines = readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const meta = lines[0]._run;
  for (const [k, v] of [["mode", o.mode], ["turns", Number(o.turns)], ["backend", o.backend]]) {
    if (meta[k] !== v) throw new Error(`${o["retry-errors"]} was run with ${k} ${meta[k]}, not ${v}. Give the same settings.`);
  }
  const failed = new Set(lines.slice(1).filter((r) => r.result === "error").map((r) => `${r.server}/${r.id}`));
  jobs = jobs.filter((j) => failed.has(`${j.server.id}/${j.q.id}`));
  retry = { path, lines, meta };
  if (!jobs.length) {
    console.log(`${o["retry-errors"]}: no errors to rerun.`);
    process.exit(0);
  }
}

const contextFor = (s) => {
  const shown = o.mode === "all" ? servers : [s];
  return { system: systemFor(shown, today), tools: toolsFor(shown, { prefix: true }) };
};

if (o["dry-run"]) {
  const sizes = jobs.map((j) => {
    const { system, tools } = contextFor(j.server);
    return Math.round((system.length + JSON.stringify(tools).length + j.q.q.length) / 4);
  });
  const total = sizes.reduce((a, b) => a + b, 0);
  console.log(`${jobs.length} questions, mode ${o.mode}, about ${total.toLocaleString()} input tokens for first turns before caching`);
  console.log(`(about ${Math.round(total / jobs.length).toLocaleString()} a question; questions that go past one turn send that again plus the tool results)`);
  process.exit(0);
}

if (!o.model) throw new Error("--model is required");
const backend =
  o.backend === "anthropic"
    ? anthropicBackend({ model: o.model })
    : o.backend === "openai"
      ? openaiBackend({ model: o.model, base: o.base, keyEnv: o["key-env"], label: o.label, extra: o.extra ? JSON.parse(o.extra) : {} })
      : (() => {
          throw new Error("--backend is anthropic or openai");
        })();
const label = o.label ?? backend.label;
const pool = turns > 1 ? new ServerPool(servers) : null;

mkdirSync(join(ROOT, "runs"), { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
// A retry writes to a scratch file first, and merges into the original run only once every retried question has an answer.
const file = retry
  ? `${retry.path}.retry-${stamp}`
  : join(ROOT, "runs", `${stamp}__${label.replace(/[^\w.-]+/g, "-")}__${o.mode}.jsonl`);
writeFileSync(
  file,
  JSON.stringify({
    _run: retry
      ? { ...retry.meta, retried: [...(retry.meta.retried ?? []), { date: today, questions: jobs.length }] }
      : { label, model: o["model-name"] ?? o.model, backend: o.backend, mode: o.mode, turns, instructions: true, date: today, servers: servers.map((s) => ({ id: s.id, repo: s.repo, commit: s.commit })) },
  }) + "\n"
);

let next = 0;
let done = 0;
const tally = {};
async function worker() {
  while (next < jobs.length) {
    const { server, q } = jobs[next++];
    const { system, tools } = contextFor(server);
    const base = { server: server.id, id: q.id, q: q.q, expected: q.accept.map((t) => `${server.id}${SEP}${t}`).join(" or "), corrected: q.corrected };
    let row;
    try {
      const got = await playQuestion({ backend, pool, system, tools, question: q.q, expectedServer: server.id, expected: q.accept, turns });
      row = { ...base, ...got, picked: got.path[0]?.tool ?? null };
    } catch (err) {
      row = { ...base, result: "error", error: String(err.message ?? err).slice(0, 400) };
    }
    appendFileSync(file, JSON.stringify(row) + "\n");
    tally[row.result] = (tally[row.result] ?? 0) + 1;
    done++;
    if (done % 10 === 0 || done === jobs.length) console.log(`${done}/${jobs.length}  ${JSON.stringify(tally)}`);
  }
}

console.log(`${label}, mode ${o.mode}, up to ${turns} turn(s): ${jobs.length} questions -> ${file.slice(ROOT.length + 1)}`);
try {
  await Promise.all(Array.from({ length: Math.max(1, Number(o.workers)) }, worker));
} finally {
  await pool?.close();
}

if (retry) {
  const fresh = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const answers = new Map(fresh.slice(1).map((r) => [`${r.server}/${r.id}`, r]));
  const merged = [fresh[0], ...retry.lines.slice(1).map((r) => answers.get(`${r.server}/${r.id}`) ?? r)];
  writeFileSync(retry.path, merged.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const { unlinkSync } = await import("node:fs");
  unlinkSync(file);
  const left = merged.slice(1).filter((r) => r.result === "error").length;
  console.log(`Merged into ${retry.path.slice(ROOT.length + 1)}: ${answers.size} rerun, ${left} error(s) left.`);
}
