#!/usr/bin/env node
// Builds each server in servers.json at its pinned commit, then saves two things per server:
//   snapshots/<id>.json  the tools the server lists (name, description, input schema): what a model sees
//   questions/<id>.json  the server's own eval/questions.json, reduced to the question and the tool it names
// Runs read these files for what the model sees. A run with --turns above 1 also starts the built
// servers, to answer the tools a model calls before the one it is graded on.
//
//   node scripts/fetch.mjs            every server
//   node scripts/fetch.mjs council    one server
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startServer } from "../src/servers.mjs";
import { ROOT, loadServers } from "../src/config.mjs";
import { extractQuestions } from "../src/questions.mjs";

const only = process.argv[2];
const servers = loadServers().filter((s) => !only || s.id === only);
if (!servers.length) {
  console.error(`No server named ${only} in servers.json.`);
  process.exit(1);
}

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString();

for (const dir of ["snapshots", "questions", ".servers"]) mkdirSync(join(ROOT, dir), { recursive: true });

for (const s of servers) {
  const dir = join(ROOT, ".servers", s.id);
  console.log(`\n${s.id}: ${s.repo} @ ${s.commit.slice(0, 12)}`);
  if (!existsSync(dir)) run("git", ["clone", "--quiet", `https://github.com/${s.repo}.git`, dir]);
  run("git", ["fetch", "--quiet", "origin", s.commit], dir);
  run("git", ["checkout", "--quiet", "--detach", s.commit], dir);
  // --ignore-scripts: no install hooks from the dependency tree run on this machine.
  run("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"], dir);
  run("npm", ["run", "--silent", "build"], dir);
  // Native modules (better-sqlite3) need their own build step, which --ignore-scripts skipped.
  if (s.rebuild?.length) run("npm", ["rebuild", ...s.rebuild, "--loglevel=error"], dir);
  const client = await startServer(s);
  const tools = [];
  let cursor;
  do {
    const page = await client.listTools(cursor ? { cursor } : {});
    tools.push(...page.tools);
    cursor = page.nextCursor;
  } while (cursor);
  const server = client.getServerVersion();
  const instructions = client.getInstructions() ?? null;
  await client.close();

  writeFileSync(
    join(ROOT, "snapshots", `${s.id}.json`),
    JSON.stringify(
      {
        repo: s.repo,
        commit: s.commit,
        server,
        instructions,
        tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
      },
      null,
      2
    ) + "\n"
  );

  const source = JSON.parse(readFileSync(join(dir, "eval", "questions.json"), "utf8"));
  const questions = extractQuestions(source, new Set(tools.map((t) => t.name)));
  writeFileSync(
    join(ROOT, "questions", `${s.id}.json`),
    JSON.stringify(
      {
        _source: `https://github.com/${s.repo}/blob/${s.commit}/eval/questions.json`,
        _note: "Questions and expected tools are BetaNYC's own, copied unchanged (MIT). Only the fields this eval needs are kept.",
        questions,
      },
      null,
      2
    ) + "\n"
  );
  const unknown = questions.filter((q) => !q.expected_known);
  console.log(`  ${tools.length} tools, ${questions.length} questions` + (unknown.length ? `, ${unknown.length} name a tool the server does not list` : ""));
}
