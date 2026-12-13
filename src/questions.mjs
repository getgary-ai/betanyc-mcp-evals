// BetaNYC's question files come in two shapes:
//   { id, q, tool, args, ... }                 one tool
//   { id, q, steps: [{ tool, args, ... }] }    one or more tools, in order
// The tool an assistant should call first is the first one named. The rest are kept for reference.

export function expectedTools(question) {
  if (typeof question.tool === "string") return [question.tool];
  if (Array.isArray(question.steps)) return question.steps.map((s) => s.tool).filter((t) => typeof t === "string");
  return [];
}

export function extractQuestions(source, toolNames) {
  return source.questions
    .map((q) => {
      const tools = expectedTools(q);
      return {
        id: q.id,
        q: q.q,
        expected: tools[0] ?? null,
        expected_all: tools,
        expected_known: tools.length > 0 && toolNames.has(tools[0]),
      };
    })
    .filter((q) => typeof q.q === "string" && q.expected);
}
