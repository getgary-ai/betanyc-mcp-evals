# Tool choice on BetaNYC’s MCP servers

Claude Sonnet 5.5 and Gary 2.1 Oak on 121 of BetaNYC’s test questions, with one server loaded and with all eight

<sub>Gary AI · runs of 13 December 2026 · Not affiliated with BetaNYC · [One-page brief](output/pdf/tool-choice-brief.pdf) · [Five-page study](output/pdf/tool-choice-study.pdf) · [Scores and call logs](RESULTS.md) · [Run the evaluation](#7-run-the-evaluation)</sub>

## 1. Summary

[BetaNYC](https://beta.nyc), a New York civic-technology nonprofit, publishes eight Model Context Protocol (MCP) servers that let AI assistants look up City and State data, including legislation, 311 requests, the City Charter, subway elevator outages and city spending, with 134 tools between them. BetaNYC’s tests check that each tool returns the right data for a scripted call. They do not check whether an assistant that sees only the question calls that tool, and BetaNYC has [asked for that kind of test](https://github.com/BetaNYC/nys-openlegislation-mcp/issues/132).

Gary AI asked 121 of BetaNYC’s test questions to Claude Sonnet 5.5 and to Gary 2.1 Oak, Gary AI’s own model, once with only the question’s server loaded and once with all eight. We scored the tool each assistant called, then ran each matching call through BetaNYC’s own answer check. BetaNYC was not involved.

| Assistant and servers loaded | First call | First reply | Within 3 replies | Matched, wrong answer |
|---|---:|---:|---:|---:|
| [**Claude Sonnet 5.5**](RESULTS.md#run-1) one server | 88 | 110 | 115 | 0 |
| [**Gary 2.1 Oak**](RESULTS.md#run-2) one server | 106 | 108 | 120 | 6 |
| [**Claude Sonnet 5.5**](RESULTS.md#run-3) all eight | 93 | 107 | 114 | 3 |
| [**Gary 2.1 Oak**](RESULTS.md#run-4) all eight | 103 | 106 | 116 | 5 |

**Tool choice.** Within three replies, Claude matched 115 questions and Gary 120 with one server loaded, and 114 and 116 with all eight. Gary led by 18 on the first call and Claude by 2 by the end of that reply, because the Charter server asks assistants to call `get_version` first.

**Answers.** BetaNYC’s answer checks failed 0 of Claude’s matches with one server and 3 with all eight, and 6 and 5 of Gary’s. Most were on the data registry. One was Gary asking about Union Square for elevators at Union St.

**Recommendations.** A next version of these tests could run BetaNYC’s answer checks on every matching call, as section 5 does, and report first-reply scores beside first-call scores. Questions such as “Who held District 33?” could name the jurisdiction.

## 2. First call and first reply

A match means the assistant called an accepted tool on the question’s own server. One reply can request several tools, so a match can come first, later in the same reply, or in a later reply after the assistant has seen tool results. The runner allows three replies.

**Figure 1. When each run first called an accepted tool**

[![When each run first called an accepted tool, out of 121 questions. One server loaded: Claude 88 on the first call, 110 by the end of the first reply and 115 within three replies; Gary 106, 108 and 120. All eight loaded: Claude 93, 107 and 114; Gary 103, 106 and 116.](output/figures/results.png)](output/pdf/tool-choice-study.pdf)

<sub>**How to read it.** Each bar is one run of the 121 questions. Black counts the questions where the first tool the assistant requested was an accepted one. Dark grey adds those where an accepted tool came later in that same reply, and light grey those where it came after the assistant had seen tool results, in reply 2 or 3. Dashed is no match. The columns on the right are the running totals.</sub>

With one server loaded, Gary matched 18 more questions on the first call. By the end of that reply Claude had matched 2 more than Gary. Claude requested an accepted tool later in the same reply on 22 of its 33 first-call misses. Gary did so on 2 of 15 and found most of the rest in later replies.

Each setting ran once, on 13 December 2026. Claude ran through Anthropic’s API and Gary through an OpenAI-compatible endpoint on Gary AI’s server. The connection to that server dropped for 13 City Record questions in Gary’s all-server run, and we reran them with the same settings. With one run per setting, differences of a few questions may not repeat.

## 3. Where the first-call misses are

**Figure 2. First-call misses by server, one server loaded**

[![First-call misses by server with one server loaded. Claude: 16 on Charter, 7 on the data registry, 3 each on 311 and the MTA, 1 elsewhere. Gary: 5 on the MTA, 3 on the registry, 2 on Checkbook, 1 elsewhere.](output/figures/first-call-misses.png)](RESULTS.md#scores-by-server)

<sub>**How to read it.** Each pair of bars is one server: the number of its questions on which the first tool the assistant requested was not an accepted one. Checkbook Q03 is excluded. Most of Claude’s are on the Charter server.</sub>

The [Charter server’s instructions](snapshots/charter.json) tell assistants to call `get_version` before answering legal questions. On 15 of its 17 questions Claude did, and requested an accepted tool in the same reply. The first-call score counts each of those as a miss, so on this server it penalizes an assistant for following the server’s instructions.

## 4. Two call sequences

Both examples come from the runs with all eight servers loaded. [MTA question 11](https://github.com/BetaNYC/mta-mcp/blob/7393dd8761eef621fe7cbb5ce39c88c3f282a012/eval/questions.json#L285-L309) asks “Are the elevators at Union St (R) out?” Both models looked up a station, then asked for elevator outages.

| Assistant | Station looked up | Stop ID sent | That stop is | Tool | Answer check |
|---|---|---|---|---|---|
| **Claude Sonnet 5.5** | “Union St” | `R32` | Union St | Match | Right |
| **Gary 2.1 Oak** | “Union Sq” | `R20` | 14 St–Union Sq | Match | Wrong |

Both calls count as tool matches, because a match depends only on the server and tool. BetaNYC’s answer check expects no outages at R32, and Gary’s call returned two at R20.

[City Council question 3](questions/council.json) asks “Who held District 33 at the start of 2015?” With only the Council server loaded, both models called its district lookup first. With all eight loaded, both began with the State Senate and Assembly, which number their districts too.

| Assistant | First reply asked | After that |
|---|---|---|
| **Claude Sonnet 5.5** | State Senate, State Assembly and the City Council | Nothing: the City Council call matched |
| **Gary 2.1 Oak** | State Senate and State Assembly | The State Legislature twice more. Its calls failed without that server’s API key |

The question does not say which District 33, so asking would also have been a reasonable reply.

## 5. Right tool, wrong answer

A match says only that the assistant picked an accepted tool. For each matched question we ran the matching call through BetaNYC’s own offline test runner for that server, with the assistant’s arguments in place of BetaNYC’s, and applied BetaNYC’s answer check ([the check runner](scripts/check-results.mjs)). The runners replay BetaNYC’s recorded data, so the checks need no keys and contact no live service.

**Figure 3. Matched questions by answer check**

[![Matched questions by answer check. Claude, one server: 82 right, 0 wrong, 33 not checked. Gary, one server: 83 right, 6 wrong, 31 not checked. Claude, all eight: 81 right, 3 wrong, 30 not checked. Gary, all eight: 78 right, 5 wrong, 33 not checked.](output/figures/answer-checks.png)](RESULTS.md#answer-checks)

<sub>**How to read it.** Each bar is one run’s matched questions. Grey is a right answer under BetaNYC’s check and black a wrong one. Dashed is not checked. Across the four runs, 51 were not checked because BetaNYC has no check for the accepted tool used, 38 because BetaNYC’s own scripted call fails offline (mostly Council questions that need its full index), 27 because the check tests a server message instead of an answer, and 11 because there is no recorded data for the assistant’s arguments.</sub>

### The wrong answers

“Both” means the assistant got it wrong with one server loaded and with all eight.

| Question | Assistant, servers | What the matching call did |
|---|---|---|
| **Data registry Q04**<br>What joins to 311 by BBL? | Gary, both | Sent “311” as the dataset ID without looking it up. The server returned an error. |
| **Data registry Q08**<br>Where is New York City’s open data portal? | Claude, all eight | Searched “NYC Open Data”. NYC’s portal was not in the top three. |
| **Data registry Q09**<br>Where is New York State’s GIS data? | Gary, both | Added a tier 2 filter. data.gis.ny.gov was not in the top three. |
| **Data registry Q10**<br>Is the City of Albany’s open data portal up? | Gary, both<br>Claude, all eight | Asked about “Albany”, not “City of Albany”, and was told a portal exists. |
| **Data registry Q22**<br>Statewide climate and weather station data | Gary, one server | Added a tier 2 filter. Cornell’s climate center was not in the top three. |
| **Data registry Q26**<br>NYC 311 data as CSV | Gary, one server | Searched “311”. The top three were Bronx data sets on a CUNY portal. |
| **Data registry Q27**<br>How do I get NYC 311 service-request status? | Gary, one server | Asked about NYC’s data portal and was pointed to Socrata, not the 311 server. |
| **Charter and laws Q08**<br>Where is NYC’s Open Data Law in the Administrative Code? | Claude, all eight | Searched “open data law”. No § 23-50x section was in the top five. |
| **Charter and laws Q10**<br>How long can a sidewalk shed stay up? | Gary, all eight | Searched agency rules only. Admin Code § 28-220.1 was not in the top ten. |
| **MTA Q11**<br>Are the elevators at Union St (R) out? | Gary, all eight | Sent stop R20, 14 St–Union Sq, in place of R32. |

> **Checks we set aside.** Some of BetaNYC’s checks test how a server handles one exact call. Checkbook Q09, for example, checks that the server refuses a payroll search with no year, so an assistant that supplies a year can never pass it. We read every failing check and set ten aside. Each is listed with its reason in [corrections.json](corrections.json) and [RESULTS.md](RESULTS.md#answer-checks). Paging arguments such as `limit` take BetaNYC’s values, since BetaNYC recorded data for its own page sizes.

## 6. Methods and limits

### How a question is scored

1. **Present a question.** The assistant sees tools from the relevant server (`--mode one`) or the whole catalog (`--mode all`). Prefixes distinguish tools with the same name, such as `council__get_bill` and `openleg__get_bill`.
2. **Read the reply.** The first-call score checks the first tool listed. The runner also checks every call in the reply. If any call matches, the runner stops there without executing the reply’s calls.
3. **Allow setup calls.** If no call matches and another turn remains, the real servers run the requested tools. The assistant sees the results, including errors, and can try again. A question ends on a match, a reply without a tool call, or the turn limit. The default is three turns.

We had no API keys for the State Legislation or City Council servers, so setup calls to those two returned an authentication error or, for the Council’s local search, no results. Such calls came up on one question in each one-server run, two in Claude’s all-server run and six in Gary’s.

A miss can mean a different tool, the right tool name on another server, a name without its server prefix, or no tool call. A direct reply can be appropriate. For [MTA Q03](questions/mta.json), “Which stations does the 6 skip that weekend?”, the assistant received no previous messages identifying a weekend. In the one-server run Gary asked which weekend the user meant. The grader counted a miss. [Inspect the calls](RESULTS.md#calls-to-inspect) or read the [turn logic](src/episode.mjs) and [grader](src/prompt.mjs).

### The labels we reviewed

BetaNYC’s scripts are written to test the servers, so they sometimes pass a value the assistant would first have to look up. For example, Charter Q01 asks which section establishes the Independent Budget Office. The script passes § 259 to `get_section`. An assistant starting with the question alone can use `search` to find that number.

We kept the original question text and first scripted tool, accepted another tool on 16 questions, and excluded Checkbook Q03 because it tests how the server handles an invented parameter. That leaves 121 of 122 questions. We reviewed the labels after seeing the first runs, so every change is listed with its evidence. With one server per question, accepting only the original tools would give Claude 79 first-call matches and Gary 92. The reviewed labels raise those counts to 88 and 106.

| First-call matches, one server loaded | BetaNYC’s scripted tool only | With the reviewed labels |
|---|---:|---:|
| **Claude Sonnet 5.5** | 79 | 88 |
| **Gary 2.1 Oak** | 92 | 106 |

[Review each decision](RESULTS.md#corrections) · [Read the supporting evidence](corrections.json)

### The servers and questions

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

## 7. Run the evaluation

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

Use `--server mta --limit 2` for a small run, `--mode all` for the full catalog, or `--turns 1` to allow one reply without executing tools. Run `npm run check-results` after `npm run fetch` to rerun the answer checks, then `npm run report` to update [RESULTS.md](RESULTS.md) with additional runs that include server instructions. `--published` rebuilds it from the four study runs only. `runs/` also holds four earlier logs from before a bug fix, when the runner left the servers’ instructions out of the prompt. They are not part of the study, and `--include-legacy` adds them to the report.

<details>
<summary><strong>Live data access and server updates</strong></summary>

Setup calls may contact City and State services. Two servers need credentials for live data. Without them, the model may receive errors. Without a local Council index, the server starts with an empty one, so its local search returns no results.

- Set `NYS_LEGISLATION_API_KEY` for [State legislation](https://legislation.nysenate.gov/register).
- Set `LEGISTAR_TOKEN` for the [City Council](https://council.nyc.gov/legislation/api/). Use `LEGISTAR_DB_PATH` to point to a populated local index.

To update servers, change their commits in [servers.json](servers.json), run `npm run fetch` and review question and label changes with `npm test`. Shell settings override the placeholders in the configuration.

</details>

<details>
<summary><strong>Rebuild the PDFs and README charts</strong></summary>

The [figure generator](scripts/figures.py) uses the same grader as the Markdown report. It writes the pages as HTML with SVG charts and prints them with headless Google Chrome, so it needs Python 3.10+, Chrome (or `CHROME` set to a Chromium binary) and Poppler’s `pdftoppm` on your path. It uses no Python packages.

```bash
python3 scripts/figures.py
```

The generator writes to [output/](output/). It reads only the four runs in [scripts/publication.json](scripts/publication.json), and it stops if their scores change, because the captions describe specific calls. If you change those runs or the labels, update the captions, then the checksum in the generator.

</details>

## 8. Credits and feedback

Built in New York by [Gary AI](https://github.com/getgary-ai), independently of BetaNYC. The servers, questions and original expected tools are BetaNYC’s work, used under their MIT licenses. This repository is [MIT licensed](LICENSE).

If a different tool could answer a question, [open an issue](https://github.com/getgary-ai/betanyc-mcp-evals/issues) with the server, question ID and a call that demonstrates it.
