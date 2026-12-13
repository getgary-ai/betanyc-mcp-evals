import { test } from "node:test";
import assert from "node:assert/strict";
import { playQuestion } from "../src/episode.mjs";

// A backend that replays a fixed list of turns and remembers what it was handed back.
function scripted(turns) {
  const handed = [];
  return {
    handed,
    start() {
      let i = 0;
      return {
        usage: {},
        async send() {
          const calls = turns[i++] ?? [];
          return { calls: calls.map((name, k) => ({ id: `c${i}-${k}`, name, args: {} })), text: calls.length ? "" : "answer", stop: "end" };
        },
        addResults(results) {
          handed.push(...results);
        },
      };
    },
  };
}

const pool = { calls: [], async call(server, tool) { this.calls.push(`${server}__${tool}`); return { text: "ok", isError: false }; } };
const ask = (backend, turns = 3) =>
  playQuestion({ backend, pool, system: "", tools: [], question: "q", expectedServer: "mta", expected: "get_accessibility_outages", turns });

test("right on the first call runs no tool", async () => {
  pool.calls = [];
  const got = await ask(scripted([["mta__get_accessibility_outages"]]));
  assert.equal(got.result, "right");
  assert.equal(got.first, "right");
  assert.deepEqual(pool.calls, []);
});

test("a setup call is run, then the expected tool counts", async () => {
  pool.calls = [];
  const backend = scripted([["mta__resolve_station"], ["mta__get_accessibility_outages"]]);
  const got = await ask(backend);
  assert.equal(got.first, "wrong_tool");
  assert.equal(got.result, "right_after_setup");
  assert.deepEqual(pool.calls, ["mta__resolve_station"]);
  assert.equal(backend.handed.length, 1);
});

test("never reaching the expected tool keeps the first call's grade", async () => {
  const got = await ask(scripted([["mta__resolve_station"], ["mta__about_data"], ["mta__resolve_station"]]));
  assert.equal(got.result, "wrong_tool");
  assert.equal(got.path.length, 3);
});

test("the expected tool on another server is not right", async () => {
  const got = await ask(scripted([["nyc311__get_accessibility_outages"]]));
  assert.equal(got.result, "wrong_server");
});

test("--turns 1 runs no tool", async () => {
  pool.calls = [];
  const got = await ask(scripted([["mta__resolve_station"], ["mta__get_accessibility_outages"]]), 1);
  assert.equal(got.result, "wrong_tool");
  assert.deepEqual(pool.calls, []);
});

test("answering with no tool", async () => {
  const got = await ask(scripted([[]]));
  assert.equal(got.result, "no_tool");
});
