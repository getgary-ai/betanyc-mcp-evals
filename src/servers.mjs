// Starts BetaNYC's servers (built by `npm run fetch` under .servers/) and talks to them over stdio.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ROOT } from "./config.mjs";

const RESULT_CHARS = 6000;
const CALL_TIMEOUT_MS = 60_000;

/**
 * The environment a server starts with. servers.json gives placeholders for the settings a server
 * needs just to start. A real value already in your shell (a free NYS Open Legislation key, say)
 * is used instead, so tools that need it work when the eval runs them.
 */
function envFor(s, dir) {
  const env = {};
  for (const [k, v] of Object.entries(s.env ?? {})) {
    env[k] = process.env[k] || v.replaceAll("${DIR}", dir);
  }
  return env;
}

export async function startServer(s) {
  const dir = join(ROOT, ".servers", s.id);
  for (const f of s.touch ?? []) writeFileSync(join(dir, f), "", { flag: "a" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(dir, s.entry)],
    cwd: dir,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...envFor(s, dir) },
    stderr: "pipe",
  });
  const client = new Client({ name: "betanyc-mcp-evals", version: "0.2.0" });
  await client.connect(transport);
  return client;
}

/** One running copy of each server, shared by every question in a run. */
export class ServerPool {
  constructor(servers) {
    this.servers = new Map(servers.map((s) => [s.id, s]));
    this.clients = new Map();
  }

  async client(id) {
    if (!this.clients.has(id)) {
      const s = this.servers.get(id);
      if (!s) throw new Error(`no server ${id}`);
      this.clients.set(id, startServer(s));
    }
    return this.clients.get(id);
  }

  /** Runs one tool and returns its text, as an MCP client would hand it to the model. */
  async call(serverId, tool, args) {
    try {
      const client = await this.client(serverId);
      const out = await client.callTool({ name: tool, arguments: args ?? {} }, undefined, { timeout: CALL_TIMEOUT_MS });
      const text = (out.content ?? [])
        .map((c) => (c.type === "text" ? c.text : `[${c.type}]`))
        .join("\n");
      return { text: text.length > RESULT_CHARS ? text.slice(0, RESULT_CHARS) + "\n[cut for length]" : text, isError: !!out.isError };
    } catch (err) {
      return { text: `Tool call failed: ${String(err.message ?? err).slice(0, 300)}`, isError: true };
    }
  }

  async close() {
    for (const c of this.clients.values()) {
      try {
        await (await c).close();
      } catch {}
    }
  }
}
