// A backend keeps one conversation: the question, the model's tool calls, and the results the eval
// hands back. `send` asks the model for its next turn; `addResults` hands it what its calls returned.
//
// Two backends:
//   anthropic  Anthropic Messages API (ANTHROPIC_API_KEY)
//   openai     any OpenAI-compatible Chat Completions endpoint (--base, key from --key-env)

const RETRY_STATUS = new Set([408, 409, 429, 500, 502, 503, 504, 529]);

function cleanSchema(schema) {
  const { $schema, ...rest } = schema ?? { type: "object", properties: {} };
  return rest.type ? rest : { type: "object", ...rest };
}

async function post(url, headers, body, { retries = 5 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    if (res.ok) return res.json();
    const text = await res.text();
    if (!RETRY_STATUS.has(res.status) || attempt >= retries) {
      throw new Error(`${res.status} from ${new URL(url).host}: ${text.slice(0, 300)}`);
    }
    const wait = Number(res.headers.get("retry-after")) * 1000 || Math.min(60_000, 2000 * 2 ** attempt);
    await new Promise((r) => setTimeout(r, wait));
  }
}

const addUsage = (total, u) => {
  for (const [k, v] of Object.entries(u ?? {})) if (typeof v === "number") total[k] = (total[k] ?? 0) + v;
  return total;
};

export function anthropicBackend({ model, maxTokens = 1024 }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("Set ANTHROPIC_API_KEY to run the anthropic backend.");
  return {
    label: model,
    start({ system, tools, question }) {
      const toolDefs = tools.map((t) => ({ name: t.name, description: t.description ?? "", input_schema: cleanSchema(t.inputSchema) }));
      // The tool list and system prompt are the same for every question in a run: cache them.
      toolDefs[toolDefs.length - 1].cache_control = { type: "ephemeral" };
      const messages = [{ role: "user", content: question }];
      const usage = {};
      return {
        usage,
        async send() {
          const out = await post(
            "https://api.anthropic.com/v1/messages",
            { "x-api-key": key, "anthropic-version": "2023-06-01" },
            { model, max_tokens: maxTokens, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], tools: toolDefs, messages }
          );
          addUsage(usage, out.usage);
          messages.push({ role: "assistant", content: out.content });
          return {
            calls: out.content.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, args: b.input })),
            text: out.content.filter((b) => b.type === "text").map((b) => b.text).join("\n"),
            stop: out.stop_reason,
          };
        },
        addResults(results) {
          messages.push({
            role: "user",
            content: results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.text || "(empty)", is_error: r.isError })),
          });
        },
      };
    },
  };
}

export function openaiBackend({ model, base, keyEnv = "OPENAI_API_KEY", label, maxTokens = 1024, extra = {} }) {
  if (!base) throw new Error("The openai backend needs --base, e.g. https://api.openai.com/v1");
  const key = process.env[keyEnv];
  if (!key) throw new Error(`Set ${keyEnv} to run the openai backend.`);
  return {
    label: label ?? model,
    start({ system, tools, question }) {
      const toolDefs = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description ?? "", parameters: cleanSchema(t.inputSchema) } }));
      const messages = [
        { role: "system", content: system },
        { role: "user", content: question },
      ];
      const usage = {};
      return {
        usage,
        async send() {
          const out = await post(
            `${base.replace(/\/$/, "")}/chat/completions`,
            { authorization: `Bearer ${key}` },
            { model, max_tokens: maxTokens, messages, tools: toolDefs, tool_choice: "auto", ...extra }
          );
          addUsage(usage, out.usage);
          const msg = out.choices?.[0]?.message ?? {};
          messages.push({ role: "assistant", content: msg.content ?? "", ...(msg.tool_calls?.length ? { tool_calls: msg.tool_calls } : {}) });
          return {
            calls: (msg.tool_calls ?? []).map((c) => {
              let args;
              try {
                args = JSON.parse(c.function.arguments || "{}");
              } catch {
                args = { _unparsed: c.function.arguments };
              }
              return { id: c.id, name: c.function.name, args };
            }),
            text: msg.content ?? "",
            stop: out.choices?.[0]?.finish_reason,
          };
        },
        addResults(results) {
          for (const r of results) messages.push({ role: "tool", tool_call_id: r.id, content: r.text || "(empty)" });
        },
      };
    },
  };
}
