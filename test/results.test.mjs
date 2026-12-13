import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { ROOT } from "../src/config.mjs";
import { regrade } from "../src/results.mjs";

const question = { accept: ["get_section", "search"], corrected: true };
const call = (turn, name) => ({ turn, tool: "charter__" + name });

test("separates another call in the same reply from a later turn", () => {
  for (const turn of [0, 1, 2]) {
    const path = [call(0, "get_version"), call(turn, "search"), call(2, "get_section")];
    const row = regrade({ server: "charter", path }, question);
    assert.equal(row.first, "wrong_tool");
    assert.equal(row.matchTurn, turn + 1);
    assert.equal(row.result, "right_after_setup");
  }
});

test("older logs, missing calls and errors remain distinct", () => {
  const score = (fields) => regrade({ server: "charter", ...fields }, question);
  assert.equal(score({ picked: "charter__search" }).matchTurn, 1);
  assert.equal(score({ picked: "other__search" }).result, "wrong_server");
  assert.equal(score({ picked: null }).result, "no_tool");
  const error = score({ result: "error", error: "Request failed" });
  assert.equal(error.result, "error");
  assert.equal(error.matchTurn, null);
  assert.deepEqual(error.path, []);
});

test("the dated publication scores the same questions in each of its four logs", () => {
  const output = execFileSync(process.execPath, ["scripts/report.mjs", "--published", "--json"], {
    cwd: ROOT, maxBuffer: 8 * 1024 * 1024,
  });
  const { runs, catalog } = JSON.parse(output);
  const ids = catalog.flatMap((s) => s.questions.filter((q) => !q.excluded).map((q) => s.id + q.id)).sort();
  assert.equal(ids.length, 121);
  assert.equal(catalog.reduce((sum, server) => sum + server.tools, 0), 134);
  assert.deepEqual(runs.map(({ meta }) => [meta.label, meta.mode]), [
    ["claude-sonnet-5-5", "one"], ["gary2.1-oak", "one"],
    ["claude-sonnet-5-5", "all"], ["gary2.1-oak", "all"],
  ]);
  const scores = runs.map(({ meta, rows }) => {
    assert.equal(meta.instructions, true);
    assert.equal(meta.turns, 3);
    assert.deepEqual(rows.map((r) => r.server + r.id).sort(), ids);
    assert.ok(rows.every((r) => r.result !== "error"));
    return [
      rows.filter((r) => r.first === "right").length,
      ...Array.from({ length: meta.turns }, (_, i) => rows.filter((r) => r.matchTurn && r.matchTurn <= i + 1).length),
    ];
  });
  assert.deepEqual(scores, [[88, 110, 115, 115], [106, 108, 119, 120], [93, 107, 114, 114], [103, 106, 115, 116]]);
});
