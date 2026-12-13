# Choosing the right tool for New York civic data

> “Are the elevators at Union St (R) out?” · [MTA, question 11](https://github.com/BetaNYC/mta-mcp/blob/7393dd8761eef621fe7cbb5ce39c88c3f282a012/eval/questions.json#L285-L309)

Claude Sonnet 5.5 and Gary 2.1 Oak both asked for elevator outages. Only one asked about the right station.

[![With all eight servers available, Claude looked up Union St and requested outages for R32. Gary looked up Union Sq and requested outages for R20. Both calls matched the expected tool.](output/figures/stations.png)](output/pdf/tool-choice-study.pdf)

**Both calls earned a match.** That’s the limit of a tool-choice test. We check which server and tool an assistant selects. We don’t grade the arguments, returned data or final answer.

[BetaNYC](https://beta.nyc) connects AI assistants to New York City and State data through the Model Context Protocol (MCP). Its tests check what the tools return. We used its questions to study how assistants choose among 134 tools across eight servers.

**[One-page brief](output/pdf/tool-choice-brief.pdf)** · **[Five-page study](output/pdf/tool-choice-study.pdf)** · [Scores and call logs](RESULTS.md) · [Run the evaluation](#run-the-evaluation)

## Results across 121 questions

We asked each question with just its own server available, then with all eight. All [four runs](scripts/publication.json) included server instructions, tool descriptions and input schemas. Each turn is one model reply, which can request several tools.

| Servers visible | Assistant | First call | First reply | Within three turns |
|---|---|---:|---:|---:|
| One | [Claude Sonnet 5.5](RESULTS.md#run-1) | 88 (72.7%) | 110 (90.9%) | 115 (95.0%) |
| One | [Gary 2.1 Oak](RESULTS.md#run-2) | 106 (87.6%) | 108 (89.3%) | 120 (99.2%) |
| All eight | [Claude Sonnet 5.5](RESULTS.md#run-3) | 93 (76.9%) | 107 (88.4%) | 114 (94.2%) |
| All eight | [Gary 2.1 Oak](RESULTS.md#run-4) | 103 (85.1%) | 106 (87.6%) | 116 (95.9%) |

Gary AI evaluated its own model alongside Claude on December 13, 2026, using different provider interfaces. Each setting ran once. We retried 13 failed City Record requests in Gary’s all-server run. All four logs now contain 121 scored questions. Small differences in these runs offer limited evidence about how the models would perform on other tasks.

## Why the first call can mislead

[![One server per question. Claude went from 88 matches on the first call to 110, 115 and 115 by turns one, two and three. Gary went from 106 to 108, 119 and 120.](output/figures/matches.png)](output/pdf/tool-choice-study.pdf)

Gary matched 18 more questions on the first call. **By the end of that same reply, Claude had matched two more than Gary.** On 22 of its 33 first-call misses, Claude had already requested an accepted tool alongside another call.

The [Charter server](snapshots/charter.json) explains most of that swing. It asks assistants to check which version of the law is available. On 15 questions Claude listed `get_version` first and an accepted tool in the same reply. Those are the green squares below. Both calls were selected before the model saw either result.

[![One marker per question and model. On Charter, Claude matched one question on the first call and Gary matched 16. Both matched 16 by the end of the first reply.](output/figures/questions.png)](RESULTS.md#scores-by-server)

## What changes when all eight servers are available?

[![Within three turns, Claude matched 115 questions with one server and 114 with all eight. Gary matched 120 with one and 116 with all eight.](output/figures/catalog.png)](RESULTS.md#calls-to-inspect)

Consider [“Who held District 33 at the start of 2015?”](questions/council.json) With only the City Council server available, both assistants chose its district lookup first. With all eight servers available, both began with the State Senate and Assembly. Claude also requested the City Council member in its opening reply. Gary stayed with the State Legislature for three turns.

For a test of City Council routing, naming the jurisdiction would help. For a test of ambiguity, a clarifying question could be an acceptable outcome.

<details>
<summary><strong>Browse the eight question sets and the tools each server offered</strong></summary>

| Server | Scored questions | Tool definitions |
|---|---:|---:|
| New York State legislation | [12 questions](questions/openleg.json) | [31 tools](snapshots/openleg.json) |
| New York data registry | [27 questions](questions/registry.json) | [13 tools](snapshots/registry.json) |
| New York City Council | [12 questions](questions/council.json) | [28 tools](snapshots/council.json) |
| NYC 311 | [15 questions](questions/nyc311.json) | [24 tools](snapshots/nyc311.json) |
| City Charter, laws and rules | [17 questions](questions/charter.json) | [8 tools](snapshots/charter.json) |
| Checkbook NYC | [13 of 14 questions](questions/checkbook.json) | [13 tools](snapshots/checkbook.json) |
| Metropolitan Transportation Authority | [12 questions](questions/mta.json) | [7 tools](snapshots/mta.json) |
| City Record | [13 questions](questions/record.json) | [10 tools](snapshots/record.json) |

Each question file links to the original BetaNYC evaluation at the [pinned server commit](servers.json). Each snapshot includes tool names, descriptions, input schemas and server instructions.

</details>

## How scoring works

1. **Present a question.** The assistant sees tools from the relevant server (`--mode one`) or the whole catalog (`--mode all`). Prefixes distinguish tools with the same name, such as `council__get_bill` and `openleg__get_bill`.
2. **Read the reply.** The first-call score checks the first tool listed. The runner also checks every call in the reply. If any call matches, the episode stops before executing that batch.
3. **Allow setup calls.** If no call matches and another turn remains, the real servers execute the requested tools. The assistant sees the results, including errors, and can try again. The episode ends on a match, a reply without a call, or the turn limit. The default is three turns.

A miss can mean a different tool, an accepted name on the wrong server, or no tool call. A direct reply can be appropriate. For [MTA Q03](questions/mta.json), “Which stations does the 6 skip that weekend?”, the assistant received no previous messages identifying a weekend. In the one-server run Gary asked which weekend the user meant. The grader counted a miss. [Inspect the calls](RESULTS.md#calls-to-inspect) or read the [turn logic](src/episode.mjs) and [grader](src/prompt.mjs).

### Why we reviewed the labels

BetaNYC’s scripted calls sometimes supply information the assistant needs to discover. For example, Charter Q01 asks which section establishes the Independent Budget Office. The script passes § 259 to `get_section`. An assistant starting with the question alone can use `search` to find that number.

We kept the original question text and first scripted tool, accepted another tool on 16 questions, and excluded Checkbook Q03 because it tests how the server handles an invented parameter. That leaves **121 of 122 questions**. Earlier misses informed the review. With one server per question, accepting only the original tools would give Claude 79 first-call matches and Gary 92. The reviewed labels raise those counts to 88 and 106.

[Review each decision](RESULTS.md#corrections) · [Read the supporting evidence](corrections.json) · [See the original BetaNYC proposal](https://github.com/BetaNYC/nys-openlegislation-mcp/issues/132)

## Run the evaluation

Use Node.js 22.16 or newer. The archived questions, snapshots and logs are included. To inspect the workload and rebuild the published score tables without a model key or live servers, run these commands.

```bash
npm ci
npm test
npm run eval -- --dry-run
npm run report -- --published
```

To run a live evaluation, build the pinned servers with `npm run fetch`. This also refreshes the snapshots and question files. Set the provider key in your shell, then choose **one** of the following commands. Live requests may incur provider charges.

```bash
# Anthropic with ANTHROPIC_API_KEY
npm run eval -- --backend anthropic --model claude-sonnet-5-5 --mode one

# OpenAI-compatible endpoint with OPENAI_API_KEY and your model ID in MODEL
npm run eval -- --backend openai --base https://api.openai.com/v1 --model "$MODEL" --mode one
```

Use `--server mta --limit 2` for a small run, `--mode all` for the full catalog, or `--turns 1` to allow one reply without executing tools. Run `npm run report` to update [RESULTS.md](RESULTS.md) with additional runs that include server instructions. Use `--include-legacy` to include the earlier logs, or `--published` to restore the four study runs.

<details>
<summary><strong>Live data access and server updates</strong></summary>

Setup calls may contact City and State services. Two servers need credentials for live data. Without them, the model may receive errors. The Council’s local index is also a placeholder by default.

- Set `NYS_LEGISLATION_API_KEY` for [State legislation](https://legislation.nysenate.gov/register).
- Set `LEGISTAR_TOKEN` for the [City Council](https://council.nyc.gov/legislation/api/). Use `LEGISTAR_DB_PATH` to point to a populated local index.

To update servers, change their commits in [servers.json](servers.json), run `npm run fetch` and review question and label changes with `npm test`. Shell settings override the placeholders in the configuration.

</details>

<details>
<summary><strong>Rebuild the PDFs and README charts</strong></summary>

The [figure generator](scripts/figures.py) uses the same grader as the Markdown report. It needs Python 3.10+, ReportLab and Poppler’s `pdftoppm` on your path. Run the following in a Python environment.

```bash
python3 -m pip install reportlab==4.4.9
python3 scripts/figures.py
```

The generator writes to [output/](output/) and checks the dated inputs before rendering. New local logs stay out of the edition. If the selected data changes, review the analysis and captions before updating the input digest. The [run list](scripts/publication.json) identifies the four source logs.

</details>

## Credits and feedback

Built in New York by [Gary AI](https://github.com/getgary-ai), independently of BetaNYC. The servers, questions and original expected tools are BetaNYC’s work, used under their MIT licenses. This repository is [MIT licensed](LICENSE).

If a different tool could answer a question, [open an issue](https://github.com/getgary-ai/betanyc-mcp-evals/issues) with the server, question ID and a call that demonstrates it.
