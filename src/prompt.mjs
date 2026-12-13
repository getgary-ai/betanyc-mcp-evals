// What the model is given, built the way an MCP client such as Claude Desktop or Cursor builds it:
// each server's own instructions in the system prompt, and its tools under a per-server prefix
// so two servers with a tool of the same name stay apart.

export const SEP = "__";

export function toolsFor(servers, { prefix }) {
  return servers.flatMap((s) => s.tools.map((t) => ({ ...t, name: prefix ? `${s.id}${SEP}${t.name}` : t.name })));
}

export function systemFor(servers, today) {
  const parts = [
    "You are a helpful assistant. Use the tools when they can answer the question.",
    `Today's date is ${today}.`,
  ];
  for (const s of servers) {
    if (s.instructions) parts.push(`<server name="${s.id}">\n${s.instructions}\n</server>`);
  }
  return parts.join("\n\n");
}

/** Splits a prefixed tool name back into server and tool. Unprefixed names keep server null. */
export function splitName(name, { prefix }) {
  if (!name) return { server: null, tool: null };
  if (!prefix) return { server: null, tool: name };
  const i = name.indexOf(SEP);
  return i < 0 ? { server: null, tool: name } : { server: name.slice(0, i), tool: name.slice(i + SEP.length) };
}

/**
 * right       an accepted tool on the expected server
 * wrong_server  an accepted tool's name, but on another server (only possible with every server loaded)
 * wrong_tool  another tool
 * no_tool     answered without calling a tool
 *
 * `expected` is one tool name, or a list of accepted names (see corrections.json).
 */
export function grade({ expectedServer, expected, picked, prefix }) {
  if (!picked) return "no_tool";
  const { server, tool } = splitName(picked, { prefix });
  const accepted = Array.isArray(expected) ? expected : [expected];
  if (!accepted.includes(tool)) return "wrong_tool";
  if (prefix && server !== expectedServer) return "wrong_server";
  return "right";
}
