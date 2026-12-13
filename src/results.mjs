import { grade, SEP } from "./prompt.mjs";

// Re-score from the recorded calls. A later call may be in the very same reply.
// Paths store zero-based turns, while the report presents turns starting at one.
export function regrade(row, question) {
  const expected = question.accept.map((tool) => row.server + SEP + tool).join(" or ");
  const path = row.path ?? (row.picked ? [{ tool: row.picked, turn: 0 }] : []);
  const base = { ...row, path, expected, corrected: question.corrected, matchTurn: null };
  if (row.result === "error") return base;
  const check = (picked) => grade({ expectedServer: row.server, expected: question.accept, picked, prefix: true });
  const first = check(path[0]?.tool);
  const match = path.find((p) => check(p.tool) === "right");
  return {
    ...base,
    first,
    matchTurn: match ? (match.turn ?? 0) + 1 : null,
    result: first === "right" ? "right" : match ? "right_after_setup" : first,
  };
}
