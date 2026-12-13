// One question, played out the way an assistant would: the model calls tools, the real servers answer,
// and the model goes on, for up to `turns` model turns. It stops as soon as the model calls the expected
// tool (that tool is never run) or answers without a tool.
//
// Two grades come out of it:
//   first   the model's very first tool call, the strict grade
//   result  "right" when the first call is the expected tool; "right_after_setup" when the model first
//           called other tools (looked up a station id, checked a version) and then the expected one;
//           otherwise the first call's grade (wrong_tool, wrong_server, no_tool)
import { grade, splitName } from "./prompt.mjs";

export async function playQuestion({ backend, pool, system, tools, question, expectedServer, expected, turns = 3 }) {
  const convo = backend.start({ system, tools, question });
  const path = [];
  let text = "";
  let stop;
  let reached = false;

  for (let turn = 0; turn < turns; turn++) {
    const reply = await convo.send();
    text = reply.text || text;
    stop = reply.stop;
    if (!reply.calls.length) break;
    for (const c of reply.calls) path.push({ turn, tool: c.name, args: c.args });
    if (reply.calls.some((c) => grade({ expectedServer, expected, picked: c.name, prefix: true }) === "right")) {
      reached = true;
      break;
    }
    if (turn === turns - 1 || !pool) break;
    const results = await Promise.all(
      reply.calls.map(async (c) => {
        const { server, tool } = splitName(c.name, { prefix: true });
        const out = server ? await pool.call(server, tool, c.args) : { text: `There is no tool named ${c.name}.`, isError: true };
        return { id: c.id, ...out };
      })
    );
    convo.addResults(results);
  }

  const first = grade({ expectedServer, expected, picked: path[0]?.tool ?? null, prefix: true });
  const result = first === "right" ? "right" : reached ? "right_after_setup" : first;
  return { first, result, path, text: text.slice(0, 600), stop, usage: convo.usage };
}
