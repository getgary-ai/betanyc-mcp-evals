#!/usr/bin/env node
// Did the matching call get the right answer? For every question an assistant matched, take the
// call that matched and run it through BetaNYC's own eval runner for that server, with the
// assistant's arguments in place of BetaNYC's scripted ones. The runners are offline: they replay
// BetaNYC's recorded data and apply BetaNYC's own answer checks.
//
//   node scripts/check-results.mjs              the four published runs
//   node scripts/check-results.mjs <run.jsonl>  other runs
//
// Writes result-checks.json. A question is only judged when BetaNYC's scripted call for the same
// step passes in the same runner; otherwise it is "not checked", with the reason.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, loadSnapshots } from "../src/config.mjs";
import { SEP } from "../src/prompt.mjs";

const RUNNERS = {
  openleg: ["node", "eval/run.js"],
  registry: ["node", "dist/cli.js", "eval"],
  council: ["node", "scripts/eval.mjs"],
  nyc311: ["node", "eval/run.mjs"],
  charter: ["node", "eval/run.mjs"],
  checkbook: ["node", "eval/run.mjs"],
  mta: ["node", "eval/run.mjs"],
  record: ["node", "eval/run.mjs"],
};

const servers = loadSnapshots();
const accepts = new Map(servers.flatMap((s) => s.questions.map((q) => [`${s.id}/${q.id}`, q])));
const files = process.argv.slice(2).length
  ? process.argv.slice(2).map((f) => f.replace(/^runs\//, ""))
  : JSON.parse(readFileSync(join(ROOT, "scripts/publication.json"), "utf8"));

const dir = (sid) => join(ROOT, ".servers", sid);
const qfile = (sid) => join(dir(sid), "eval", "questions.json");
for (const sid of Object.keys(RUNNERS)) {
  if (!existsSync(qfile(sid))) throw new Error(`${sid}: no eval/questions.json. Run npm run fetch first.`);
}
const RULES = new Map((JSON.parse(readFileSync(join(ROOT, "corrections.json"), "utf8")).result_checks?.rules ?? []).map((r) => [`${r.server}/${r.id}`, r]));
const dropChecks = (step, rule) => {
  if (!rule?.drop_check || !step.check) return step;
  const check = { ...step.check };
  for (const k of rule.drop_check) delete check[k];
  return { ...step, check };
};
const original = Object.fromEntries(Object.keys(RUNNERS).map((sid) => [sid, JSON.parse(readFileSync(qfile(sid), "utf8"))]));
const listOf = (doc) => (Array.isArray(doc) ? doc : doc.questions);

// Paging and size arguments change how many rows come back, not which. Several of BetaNYC's checks
// assert the exact paging text, and the recorded data only covers the scripted page size, so these
// take BetaNYC's values (or the server default, where the script leaves them out).
const PAGING = new Set(["limit", "page_size", "offset", "page", "top_per_group"]);
function withScriptPaging(args, scripted) {
  const out = Object.fromEntries(Object.entries(args).filter(([k]) => !PAGING.has(k)));
  for (const k of PAGING) if (k in scripted) out[k] = scripted[k];
  return out;
}

// The scripted question, reduced to the one step that uses `tool`, with `args` in place of the script's.
function reduce(q, tool, args, rule) {
  if (q.steps) {
    const step = q.steps.find((s) => s.tool === tool);
    return step && { ...q, steps: [dropChecks({ ...step, args: args ? withScriptPaging(args, step.args ?? {}) : step.args }, rule)] };
  }
  return q.tool === tool ? { ...q, args: args ? withScriptPaging(args, q.args ?? {}) : q.args } : null;
}

// Run BetaNYC's runner on a replacement questions list; return id -> { status, detail }.
function runBatch(sid, questions) {
  const doc = original[sid];
  const replaced = Array.isArray(doc) ? questions : { ...doc, questions };
  writeFileSync(qfile(sid), JSON.stringify(replaced, null, 2));
  try {
    const [cmd, ...args] = RUNNERS[sid];
    const r = spawnSync(cmd, args, { cwd: dir(sid), encoding: "utf8", timeout: 600_000, env: { ...process.env } });
    const out = `${r.stdout}\n${r.stderr}`.split("\n");
    const found = {};
    for (const [i, line] of out.entries()) {
      const id = line.match(/\b(Q\d+)\b/)?.[1];
      const word = line.match(/\b(PASS|pass|FAIL|fail|MISS|skipped)\b/)?.[1]?.toLowerCase();
      const status = word === "miss" ? "fail" : word;
      if (!id || !status || found[id]) continue;
      // Indented lines after a FAIL carry the reasons in some runners.
      const extra = out.slice(i + 1).filter((l, j, a) => /^\s{3,}\S/.test(l) && a.slice(0, j).every((x) => /^\s{3,}\S/.test(x)));
      found[id] = { status, detail: [line.trim(), ...extra.map((l) => l.trim())].join(" | ").slice(0, 600) };
    }
    return found;
  } finally {
    spawnSync("git", ["checkout", "-q", "--", "."], { cwd: dir(sid) });
    spawnSync("git", ["clean", "-q", "-fd"], { cwd: dir(sid) });
  }
}

// The runner's failure line without its status word, question id, question text and table pipes.
function cleanDetail(detail, q) {
  return detail.split(/\s\|\s|\|/).map((t) => t.replace(/\*\*/g, "").trim())
    .filter((t) => t && !/^(FAIL|PASS|MISS|fail|pass)$/.test(t) && !/^Q\d+$/.test(t) && !/^(FAIL|PASS)\s+Q\d+/.test(t) && t !== q.q && t !== q.tool)
    .map((t) => t.replace(/^FAIL:\s*/, "")).join("; ");
}

const result = { _about: "Generated by scripts/check-results.mjs. For each matched question: whether BetaNYC's own answer check passes when the matching call is run with the assistant's arguments.", runs: {} };
const baselineCache = {};

for (const file of files) {
  const lines = readFileSync(join(ROOT, "runs", file), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const checks = {};
  const todo = {}; // sid -> [{ key, question }]
  for (const row of lines.slice(1)) {
    const q = accepts.get(`${row.server}/${row.id}`);
    if (!q || q.excluded || row.result === "error") continue;
    const match = (row.path ?? []).find((p) => {
      const [sid, tool] = (p.tool ?? "").split(SEP);
      return sid === row.server && q.accept.includes(tool);
    });
    if (!match) continue;
    const tool = match.tool.split(SEP)[1];
    const scripted = listOf(original[row.server]).find((x) => x.id === row.id);
    const key = `${row.server}/${row.id}`;
    const rule = RULES.get(key);
    if (rule?.not_applicable && (!rule.when_arg || rule.when_arg in (match.args ?? {}))) {
      checks[key] = { status: "not_checked", reason: rule.reason, args: match.args ?? {} };
      continue;
    }
    const mine = scripted && reduce(scripted, tool, match.args ?? {}, rule);
    if (!mine) {
      checks[key] = { status: "not_checked", reason: `BetaNYC's script has no ${tool} step to check against` };
      continue;
    }
    (todo[row.server] ??= []).push({ key, tool, scripted, mine, rule, args: match.args ?? {} });
  }
  for (const [sid, items] of Object.entries(todo)) {
    const baseKey = (it) => `${it.key}/${it.tool}`;
    const missing = items.filter((it) => !(baseKey(it) in baselineCache));
    if (missing.length) {
      const got = runBatch(sid, missing.map((it) => reduce(it.scripted, it.tool, null, it.rule)));
      for (const it of missing) baselineCache[baseKey(it)] = got[it.scripted.id] ?? { status: "missing", detail: "runner printed no line" };
    }
    const got = runBatch(sid, items.map((it) => it.mine));
    for (const it of items) {
      const b = baselineCache[baseKey(it)];
      const m = got[it.scripted.id] ?? { status: "missing", detail: "runner printed no line" };
      if (b.status !== "pass") {
        checks[it.key] = { status: "not_checked", reason: `BetaNYC's scripted call does not pass offline here (${b.status})`, args: it.args };
      } else if (m.status !== "pass" && /no recorded fixture|no fixture for|runner printed no line/.test(m.detail)) {
        checks[it.key] = { status: "not_checked", reason: "BetaNYC has no recorded data for these arguments", args: it.args, detail: m.detail };
      } else {
        checks[it.key] = { status: m.status === "pass" ? "right_result" : "wrong_result", args: it.args, detail: m.detail };
        if (m.status !== "pass") checks[it.key].found = cleanDetail(m.detail, it.scripted);
      }
    }
  }
  result.runs[file] = checks;
  const tally = {};
  for (const c of Object.values(checks)) tally[c.status] = (tally[c.status] ?? 0) + 1;
  console.log(file, JSON.stringify(tally));
}
writeFileSync(join(ROOT, "result-checks.json"), JSON.stringify(result, null, 2) + "\n");
console.log("Wrote result-checks.json");
