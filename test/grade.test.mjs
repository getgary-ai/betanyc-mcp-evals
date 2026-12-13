import { test } from "node:test";
import assert from "node:assert/strict";
import { grade, splitName, toolsFor } from "../src/prompt.mjs";
import { extractQuestions } from "../src/questions.mjs";

test("grades the four outcomes", () => {
  const g = (picked) => grade({ expectedServer: "council", expected: "get_bill", picked, prefix: true });
  assert.equal(g("council__get_bill"), "right");
  assert.equal(g("openleg__get_bill"), "wrong_server");
  assert.equal(g("council__search_bills"), "wrong_tool");
  assert.equal(g(null), "no_tool");
});

test("splits prefixed names on the first separator only", () => {
  assert.deepEqual(splitName("nyc311__get_service_request", { prefix: true }), { server: "nyc311", tool: "get_service_request" });
});

test("tool names stay within the 64-character limit APIs enforce", () => {
  const long = { id: "registry", tools: [{ name: "x".repeat(50) }] };
  const [t] = toolsFor([long], { prefix: true });
  assert.ok(t.name.length <= 64, `${t.name.length} characters`);
});

test("reads both question shapes and keeps the first tool", () => {
  const qs = extractQuestions(
    {
      questions: [
        { id: "Q01", q: "one tool", tool: "get_bill" },
        { id: "Q02", q: "two steps", steps: [{ tool: "search" }, { tool: "get_section" }] },
        { id: "Q03", q: "no tool named" },
      ],
    },
    new Set(["get_bill", "search"])
  );
  assert.deepEqual(
    qs.map((q) => [q.id, q.expected, q.expected_all.length, q.expected_known]),
    [
      ["Q01", "get_bill", 1, true],
      ["Q02", "search", 2, true],
    ]
  );
});

test("a corrected question accepts every listed tool", () => {
  const g = (picked) => grade({ expectedServer: "charter", expected: ["search", "get_section"], picked, prefix: true });
  assert.equal(g("charter__search"), "right");
  assert.equal(g("charter__get_section"), "right");
  assert.equal(g("charter__get_version"), "wrong_tool");
});

test("every correction matches BetaNYC's expected tool and keeps it accepted", async () => {
  const { loadSnapshots, loadCorrections } = await import("../src/config.mjs");
  const servers = loadSnapshots(); // throws if a correction's `was` no longer matches questions/
  for (const c of loadCorrections().values()) {
    const q = servers.find((s) => s.id === c.server)?.questions.find((x) => x.id === c.id);
    assert.ok(q, `${c.server} ${c.id} is not in questions/`);
    assert.equal(q.q, c.q, `${c.server} ${c.id}: question text changed`);
    assert.ok(c.exclude || c.accept?.includes(c.was), `${c.server} ${c.id}: BetaNYC's own tool must stay accepted`);
    assert.ok(!(c.exclude && c.accept), `${c.server} ${c.id}: exclude or accept, not both`);
    assert.ok(c.reason && c.evidence, `${c.server} ${c.id}: needs a reason and evidence`);
  }
});
