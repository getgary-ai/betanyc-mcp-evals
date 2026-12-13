# BetaNYC MCP tool-choice evals

[BetaNYC](https://beta.nyc) publishes MCP servers that connect AI assistants to New York City and State data: 311, the City Council, State legislation, the City Record, Checkbook NYC, the City Charter and laws, MTA service, and a registry of New York data portals. Each server comes with its own eval that checks its tools give the right answers.

This repo checks the step before that: **when a person asks a question, does the assistant pick the right tool?** This is the "tool-choice evals" idea in [nys-openlegislation-mcp#132](https://github.com/BetaNYC/nys-openlegislation-mcp/issues/132).

Results are in [RESULTS.md](RESULTS.md).

## How it works

1. `npm run fetch` builds each server in [servers.json](servers.json) at a pinned commit and saves:
   - `snapshots/<server>.json`: the server's instructions and its tool list (names, descriptions, input schemas), which is exactly what a model sees.
   - `questions/<server>.json`: the questions from the server's own `eval/questions.json`, with the tool BetaNYC's eval says answers each one. The questions and expected tools are BetaNYC's, unchanged.
2. `npm run eval` sends each question to a model along with the tools, the way an MCP client such as Claude Desktop or Cursor would, and records the tools the model calls.
3. `npm run report` writes [RESULTS.md](RESULTS.md): a score per server and every miss, showing the question, the expected tool and the tools the model called.

## Setup calls

A model often calls one tool to prepare for another: it looks up a subway station's ID before asking for that station's elevator outages, or checks which version of the law is loaded before reading a Charter section. Grading only the first call would count those as misses.

So each question runs for up to three model turns (`--turns`, default 3). When the model calls a tool other than the expected one, the real server runs it and hands the result back, and the model goes on. The eval stops as soon as the model calls the expected tool, which itself is never run. Two grades come out:

- **First call**: the first tool call was the expected one.
- **Within N turns**: the model reached the expected tool within N turns, after any setup calls.

`--turns 1` grades the first call only and runs no tool at all.

Setup calls run against the real servers, so some reach City and State services: at most two calls per question, and only for tools the model chose before the expected one. Two servers need a key for their live tools. Both are free, and with neither set those tools answer with an error, which the model sees:

- `NYS_LEGISLATION_API_KEY` for State Legislation: [register here](https://legislation.nysenate.gov/register)
- `LEGISTAR_TOKEN` for the City Council: [request one here](https://council.nyc.gov/legislation/api/)

Set them in your shell before `npm run eval`. The Council server's local index is a placeholder in this setup, so its local-index tools find nothing; see `servers.json`.

## Two modes

- **One server** (`--mode one`): the model sees only the server the question was written for. This tests whether that server's tool names and descriptions point to the right tool.
- **All servers** (`--mode all`): the model sees all eight servers at once, about 130 tools, as a person with every BetaNYC server installed would. Several servers share tool names (`get_bill`, `search_bills` and `list_committees` exist in both the Council and State Legislation servers; `find_district` and `get_calendar` in both 311 and State Legislation), so this mode also tests whether the model picks the right *server*.

Tools are named `<server>__<tool>` in both modes, as MCP clients do, so that tools with the same name on different servers stay distinct.

## Where the questions come from, and what we changed

The questions are BetaNYC's own, from each server's `eval/questions.json`. Those evals were written for a different job: they check each server's answers to scripted calls, not which tool an assistant picks. Their MTA eval says this outright. Most of the time the scripted tool is also the tool an assistant should pick, but not always:

- **The scripted call already holds the answer.** Charter Q01 asks which section sets up the Independent Budget Office, and its step calls `get_section` with "§ 259". An assistant doesn't know the number until it searches.
- **The step tests a guard, not a choice.** Checkbook Q02 calls `search_contracts` with a vendor name to check the server refuses it, while the server's own description tells assistants to use `search_spending` for that.
- **The step answers from a frozen clock.** City Record Q13 asks about January 7, 2026, and its step answers from a recording made at that time; asked live, the tool it names cannot see that day.
- **Another tool answers more directly,** going by the server's own tool descriptions.

On 2026-12-13 every question was read against the server's tool descriptions. Where BetaNYC's tool is not the right first choice for an assistant, [corrections.json](corrections.json) adds the tool that is. Each correction was run against the server at the pinned commit, and the entry records what came back. One question that only tests a guard is left out of the score. BetaNYC's own tool always stays accepted, and `questions/` is left exactly as BetaNYC published it.

Questions that looked doubtful but were checked and kept are listed under `kept_after_review`. For example, registry Q22 looked as if either tool would do, but `search_datasets` returns no climate data for it, so BetaNYC's `find_sources` stays the only right answer.

RESULTS.md marks corrected questions with * and lists every correction and why. A test fails if a correction stops matching BetaNYC's question file.

A better long-term home for these labels is BetaNYC's own question files, written by the people who know the servers: for example, an `assistant_tools` field next to each step.

## Grading

| Result | Meaning |
|---|---|
| right | the tool BetaNYC's eval names, on the right server |
| wrong server | a tool with that name, but on a different server (all-servers mode only) |
| wrong tool | a different tool |
| no tool | the model answered without calling a tool |

For questions whose eval lists several steps, the first step's tool is the expected one.

A miss does not always mean the server is at fault. Sometimes another tool would also answer the question, and sometimes the question can be read more than one way. The misses table is there so a person can make that call.

## Running it

Requires Node 22.16 or later.

```bash
npm install
npm run fetch
```

Anthropic models:

```bash
ANTHROPIC_API_KEY=... npm run eval -- --backend anthropic --model claude-sonnet-5-5 --mode one
```

Any OpenAI-compatible endpoint (OpenAI, a local vLLM or Ollama server, and others):

```bash
OPENAI_API_KEY=... npm run eval -- --backend openai --base https://api.openai.com/v1 --model <model> --mode one
```

Then:

```bash
npm run report
```

Use `--dry-run` to see how many questions a run sends and roughly how many input tokens the first turns use, without sending anything. The tool list is identical for every question in a run, so most of it is cached by providers that support prompt caching.

## Updating to newer server versions

Change the commits in `servers.json` and run `npm run fetch`. Two servers need placeholder settings just to start and list their tools; see the `_env_note` entries in `servers.json`. A real value in your shell replaces the placeholder.

## About

Built by the [Gary AI](https://github.com/getgary-ai) team in New York. This repo is not affiliated with BetaNYC. The servers, questions and expected tools are BetaNYC's work, used under their MIT licenses.

MIT licensed.
