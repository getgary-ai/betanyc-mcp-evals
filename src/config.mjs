import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function loadServers() {
  return JSON.parse(readFileSync(join(ROOT, "servers.json"), "utf8")).servers;
}

/** corrections.json, keyed "server/id". */
export function loadCorrections() {
  const file = join(ROOT, "corrections.json");
  if (!existsSync(file)) return new Map();
  return new Map(JSON.parse(readFileSync(file, "utf8")).corrections.map((c) => [`${c.server}/${c.id}`, c]));
}

/**
 * Every server that has a snapshot and a question file, in servers.json order. Each question gets
 * `accept`: the tools that count as right. That is BetaNYC's expected tool, unless corrections.json
 * has an entry for the question. `excluded` questions are left out of runs and scores.
 */
export function loadSnapshots() {
  const corrections = loadCorrections();
  return loadServers()
    .filter((s) => existsSync(join(ROOT, "snapshots", `${s.id}.json`)) && existsSync(join(ROOT, "questions", `${s.id}.json`)))
    .map((s) => {
      const snap = JSON.parse(readFileSync(join(ROOT, "snapshots", `${s.id}.json`), "utf8"));
      const questions = JSON.parse(readFileSync(join(ROOT, "questions", `${s.id}.json`), "utf8")).questions.map((q) => {
        const c = corrections.get(`${s.id}/${q.id}`);
        if (c && c.was !== q.expected) throw new Error(`corrections.json: ${s.id} ${q.id} says BetaNYC expected ${c.was}, but questions/ says ${q.expected}. Check the correction against the new question file.`);
        return { ...q, accept: c?.accept ?? [q.expected], corrected: !!c?.accept, excluded: !!c?.exclude };
      });
      return { ...s, instructions: snap.instructions, tools: snap.tools, questions };
    });
}

export function listRuns() {
  const dir = join(ROOT, "runs");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort() : [];
}
