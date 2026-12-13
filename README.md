# Tool choice on BetaNYC’s MCP servers

[BetaNYC](https://beta.nyc), a New York civic-technology nonprofit, publishes eight Model Context Protocol (MCP) servers that let AI assistants look up City and State data, including legislation, 311 requests, the City Charter, subway elevator outages and city spending. Between them the servers offer 134 tools. BetaNYC’s tests check that each tool returns the right data for a scripted call. They don’t check whether an assistant that sees only the question calls that tool, and BetaNYC [has asked for that kind of test](https://github.com/BetaNYC/nys-openlegislation-mcp/issues/132).

Gary AI asked 121 of BetaNYC’s test questions to Anthropic’s Claude Sonnet 5.5 and to Gary 2.1 Oak, Gary AI’s own model. Each question ran once with only its own server loaded and once with all eight. We scored the tool each assistant called and did not grade its arguments or answers. BetaNYC was not involved.

Results:

- Within three replies, Claude matched 115 of 121 questions and Gary 120 with one server loaded. With all eight loaded, they matched 114 and 116.
- On the first call alone, Gary led by 18. By the end of the first reply, Claude led by two. The Charter server tells assistants to call `get_version` before answering legal questions, and Claude did that first, with an accepted tool later in the same reply.
- With all eight servers loaded, “Who held District 33 at the start of 2015?” went to the State Legislature’s tools. The State Senate and Assembly also have a District 33.
- A matching call can still ask about the wrong place. For elevators at Union St (R), Gary looked up Union Square, and the test scored it a match.

A next version of these tests could check the station or district ID along with the tool, and report first-reply scores beside first-call scores. Questions such as the District 33 one could name the jurisdiction.

[One-page brief](output/pdf/tool-choice-brief.pdf) · [Six-page study](output/pdf/tool-choice-study.pdf) · [Scores and call logs](RESULTS.md) · [Run the evaluation](#run-the-evaluation)

## Results across 121 questions

We asked each question twice: with only its own server’s tools available, then with all eight servers’ 134 tools. The assistant saw each server’s instructions, tool descriptions and input schemas.

A match means the assistant called an accepted tool on the question’s own server. One reply can request several tools, so the table counts matches three ways. First call checks only the first tool requested, and first reply checks every tool in that reply. Within three replies lets the assistant see tool results and reply up to twice more.

| Servers visible | Assistant | First call | First reply | Within three replies |
|---|---|---:|---:|---:|
| One | [Claude Sonnet 5.5](RESULTS.md#run-1) | 88 (72.7%) | 110 (90.9%) | 115 (95.0%) |
| One | [Gary 2.1 Oak](RESULTS.md#run-2) | 106 (87.6%) | 108 (89.3%) | 120 (99.2%) |
| All eight | [Claude Sonnet 5.5](RESULTS.md#run-3) | 93 (76.9%) | 107 (88.4%) | 114 (94.2%) |
| All eight | [Gary 2.1 Oak](RESULTS.md#run-4) | 103 (85.1%) | 106 (87.6%) | 116 (95.9%) |

Each setting ran once, on December 13, 2026. Claude ran through Anthropic’s API, and Gary through an OpenAI-compatible endpoint on Gary AI’s server. In Gary’s all-server run, the connection to that server dropped for the last 13 questions, all from City Record. We reran those 13 with the same settings. With one run per setting, differences of a few questions may not repeat.

## First call and first reply

[![One server per question. Claude went from 88 matches on the first call to 110, 115 and 115 by turns one, two and three. Gary went from 106 to 108, 119 and 120.](output/figures/matches.png)](output/pdf/tool-choice-study.pdf)

Gary matched 18 more questions on the first call. By the end of that same reply, Claude had matched two more than Gary. On 22 of its 33 first-call misses, Claude had already requested an accepted tool alongside another call.

Most of that swing comes from the [Charter server](snapshots/charter.json), whose instructions tell assistants to call `get_version` before answering legal questions. On 15 questions Claude called it first and requested an accepted tool in the same reply (the green squares below). The first-call score counts each of those as a miss, so on this server it penalizes an assistant for following the server’s instructions.

[![One marker per question and model. On Charter, Claude matched one question on the first call and Gary matched 16. Both matched 16 by the end of the first reply.](output/figures/questions.png)](RESULTS.md#scores-by-server)

## All eight servers at once

[![Within three replies, Claude matched 115 questions with one server and 114 with all eight. Gary matched 120 with one and 116 with all eight.](output/figures/catalog.png)](RESULTS.md#calls-to-inspect)

For [“Who held District 33 at the start of 2015?”](questions/council.json), both assistants chose the City Council’s district lookup first when only that server was loaded. With all eight loaded, both began with the State Senate and Assembly, which also number their districts. Claude also asked the City Council server in that first reply. Gary stayed with the State Legislature for all three replies, where its calls returned an authentication error because we ran without that server’s API key.

The question doesn’t say which District 33, so asking would also have been a reasonable reply.

## Union St or Union Square

> “Are the elevators at Union St (R) out?” · [MTA, question 11](https://github.com/BetaNYC/mta-mcp/blob/7393dd8761eef621fe7cbb5ce39c88c3f282a012/eval/questions.json#L285-L309)

With all eight servers loaded, Claude Sonnet 5.5 and Gary 2.1 Oak both asked for elevator outages. Only Claude asked about the right station.

[![With all eight servers available, Claude looked up Union St and requested outages for R32. Gary looked up Union Sq and requested outages for R20. Both calls matched the expected tool.](output/figures/stations.png)](output/pdf/tool-choice-study.pdf)

The grader counted both calls as matches, since it checks the server and tool and ignores the arguments.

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
2. **Read the reply.** The first-call score checks the first tool listed. The runner also checks every call in the reply. If any call matches, the runner stops there without executing the reply’s calls.
3. **Allow setup calls.** If no call matches and another turn remains, the real servers run the requested tools. The assistant sees the results, including errors, and can try again. A question ends on a match, a reply without a tool call, or the turn limit. The default is three turns.

We had no API keys for the State Legislation or City Council servers, so setup calls to those two returned an authentication error or, for the Council’s local search, no results. Such calls came up on one question in each one-server run, two in Claude’s all-server run and six in Gary’s.

A miss can mean a different tool, the right tool name on another server, a name without its server prefix, or no tool call. A direct reply can be appropriate. For [MTA Q03](questions/mta.json), “Which stations does the 6 skip that weekend?”, the assistant received no previous messages identifying a weekend. In the one-server run Gary asked which weekend the user meant. The grader counted a miss. [Inspect the calls](RESULTS.md#calls-to-inspect) or read the [turn logic](src/episode.mjs) and [grader](src/prompt.mjs).

### Why we reviewed the labels

BetaNYC’s scripts are written to test the servers, so they sometimes pass a value the assistant would first have to look up. For example, Charter Q01 asks which section establishes the Independent Budget Office. The script passes § 259 to `get_section`. An assistant starting with the question alone can use `search` to find that number.

We kept the original question text and first scripted tool, accepted another tool on 16 questions, and excluded Checkbook Q03 because it tests how the server handles an invented parameter. That leaves 121 of 122 questions. We reviewed the labels after seeing the first runs, so every change is listed with its evidence. With one server per question, accepting only the original tools would give Claude 79 first-call matches and Gary 92. The reviewed labels raise those counts to 88 and 106.

[Review each decision](RESULTS.md#corrections) · [Read the supporting evidence](corrections.json) · [BetaNYC’s issue asking for tool-choice tests](https://github.com/BetaNYC/nys-openlegislation-mcp/issues/132)

## Run the evaluation

Use Node.js 22.16 or newer. The archived questions, snapshots and logs are included. To inspect the workload and rebuild the published score tables without a model key or live servers, run these commands.

```bash
npm ci
npm test
npm run eval -- --dry-run
npm run report -- --published
```

To run a live evaluation, build the pinned servers with `npm run fetch`. This also refreshes the snapshots and question files. Set the provider key in your shell, then run one of these commands. Live requests may incur provider charges.

```bash
# Anthropic with ANTHROPIC_API_KEY
npm run eval -- --backend anthropic --model claude-sonnet-5-5 --mode one

# OpenAI-compatible endpoint with OPENAI_API_KEY and your model ID in MODEL
npm run eval -- --backend openai --base https://api.openai.com/v1 --model "$MODEL" --mode one
```

Use `--server mta --limit 2` for a small run, `--mode all` for the full catalog, or `--turns 1` to allow one reply without executing tools. Run `npm run report` to update [RESULTS.md](RESULTS.md) with additional runs that include server instructions. `--published` rebuilds it from the four study runs only. `runs/` also holds four earlier logs from before a bug fix, when the runner left the servers’ instructions out of the prompt. They are not part of the study, and `--include-legacy` adds them to the report.

<details>
<summary><strong>Live data access and server updates</strong></summary>

Setup calls may contact City and State services. Two servers need credentials for live data. Without them, the model may receive errors. Without a local Council index, the server starts with an empty one, so its local search returns no results.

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

The generator writes to [output/](output/). It reads only the four runs in [scripts/publication.json](scripts/publication.json), and it stops if their scores change, because the captions describe specific calls. If you change those runs or the labels, update the captions, then the checksum in the generator.

</details>

## Credits and feedback

Built in New York by [Gary AI](https://github.com/getgary-ai), independently of BetaNYC. The servers, questions and original expected tools are BetaNYC’s work, used under their MIT licenses. This repository is [MIT licensed](LICENSE).

If a different tool could answer a question, [open an issue](https://github.com/getgary-ai/betanyc-mcp-evals/issues) with the server, question ID and a call that demonstrates it.
