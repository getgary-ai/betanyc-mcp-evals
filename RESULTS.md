# Results

Right = the model called the tool BetaNYC's own eval names for that question (or one this eval also accepts, marked *), on that question's server.

- **First call**: the model's first tool call was the right one.
- **Within N turns**: the model may first call other tools (look up a station ID, check which version of the law is loaded); the real server answers them, and the model goes on. Right if it reaches the expected tool within N model turns.
- **One server**: the model sees only the server the question was written for. **All servers**: it sees all eight at once.
- For 16 questions this eval also accepts a tool BetaNYC's eval does not name, marked * below; 1 question is left out of the score. Each is explained in [Corrections](#corrections).

| Server | claude-sonnet-5-5, one server<br>first call | claude-sonnet-5-5, all servers<br>first call | claude-sonnet-5-5, one server<br>first call / within 3 turns | gary2.1-oak, one server<br>first call / within 3 turns |
|---|---|---|---|---|
| [openleg](https://github.com/BetaNYC/nys-openlegislation-mcp) | 11/12 (92%) | 11/12 (92%) | 11/12 (92%) / 12/12 (100%) | 11/12 (92%) / 11/12 (92%) |
| [registry](https://github.com/BetaNYC/ny-data-registry-mcp) | 21/27 (78%) | 19/27 (70%) | 21/27 (78%) / 26/27 (96%) | 23/27 (85%) / 27/27 (100%) |
| [council](https://github.com/BetaNYC/nyc-council-mcp) | 11/12 (92%) | 9/12 (75%) | 11/12 (92%) / 12/12 (100%) | 12/12 (100%) / 12/12 (100%) |
| [nyc311](https://github.com/BetaNYC/nyc-311-mcp) | 12/15 (80%) | 13/15 (87%) | 13/15 (87%) / 14/15 (93%) | 13/15 (87%) / 14/15 (93%) |
| [charter](https://github.com/BetaNYC/nyc-charter-laws-rules) | 1/17 (6%) | 10/17 (59%) | 1/17 (6%) / 16/17 (94%) | 15/17 (88%) / 17/17 (100%) |
| [checkbook](https://github.com/BetaNYC/nyc-checkbook-mcp) | 13/13 (100%) | 13/13 (100%) | 13/13 (100%) / 13/13 (100%) | 12/13 (92%) / 13/13 (100%) |
| [mta](https://github.com/BetaNYC/mta-mcp) | 9/12 (75%) | 9/12 (75%) | 9/12 (75%) / 12/12 (100%) | 11/12 (92%) / 12/12 (100%) |
| [record](https://github.com/BetaNYC/nyc-record-mcp) | 12/13 (92%) | 12/13 (92%) | 12/13 (92%) / 13/13 (100%) | 11/13 (85%) / 13/13 (100%) |
| **All** | **90/121 (74%)** | **96/121 (79%)** | **91/121 (75%) / 118/121 (98%)** | **108/121 (89%) / 119/121 (98%)** |

## claude-sonnet-5-5, one server

Run `2026-12-13T16-05-33__claude-sonnet-5-5__one.jsonl` on 2026-12-13, anthropic backend, model `claude-sonnet-5-5`, up to 1 turn(s).

This run predates a fix: the servers' own instructions were not in the system prompt, only their tool descriptions. Clients differ here (some pass server instructions to the model, some do not), but later runs include them, so compare with care.

| Question | Expected | Called | Result |
|---|---|---|---|
| openleg Q06: What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` | wrong tool |
| registry Q04: What joins to 311 by BBL? | `registry__find_joinable` | `registry__search_datasets` | wrong tool |
| registry Q10*: Is the City of Albany's open data portal up? | `registry__list_sources_for_place or registry__check_source` | `registry__find_sources` | wrong tool |
| registry Q11: How do I query NYC Council legislation? | `registry__how_to_query` | `registry__find_sources` | wrong tool |
| registry Q13: Suffolk County parcel data? | `registry__search_datasets` | `registry__list_sources_for_place` | wrong tool |
| registry Q22: Statewide climate and weather station data | `registry__find_sources` | `registry__search_datasets` | wrong tool |
| registry Q27: How do I get NYC 311 service-request status? | `registry__how_to_query` | `registry__search_datasets` | wrong tool |
| council Q11: How did the Finance Committee vote on Res 0551-2026? | `council__vote_breakdown` | `council__get_bill_history` | wrong tool |
| nyc311 Q05: What has been reported to 311 at Jacob Riis Park in Queens? | `nyc311__address_history` | `nyc311__find_district` | wrong tool |
| nyc311 Q08: How many 311 requests in Council District 1 are not closed yet, and what status are they in? | `nyc311__find_requests` | `nyc311__still_open` | wrong tool |
| nyc311 Q11: I smell gas in my building. Should I report it to 311? | `nyc311__how_to_report` | (no tool) | no tool |
| charter Q01*: Which Charter section sets up the Independent Budget Office? | `charter__search or charter__get_section` | `charter__get_version` | wrong tool |
| charter Q02*: Where is the City Administrative Procedure Act's rulemaking section in the Charter? | `charter__search or charter__get_section` | `charter__get_version` | wrong tool |
| charter Q03*: What does the Charter say about the Uniform Land Use Review Procedure? | `charter__get_section or charter__search` | `charter__get_version` | wrong tool |
| charter Q04*: Which Charter section covers civilian complaints against police officers? | `charter__search or charter__get_section` | `charter__get_version` | wrong tool |
| charter Q05*: Which Charter section sets up community boards? | `charter__get_section or charter__search` | `charter__get_version` | wrong tool |
| charter Q06*: Which Charter section creates the Office of Administrative Trials and Hearings? | `charter__search or charter__get_section` | `charter__get_version` | wrong tool |
| charter Q07: What are Chapter 1 and Chapter 2 of the Charter about? | `charter__get_title` | `charter__get_version` | wrong tool |
| charter Q09: What is the penalty for a sidewalk shed left up too long? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q08: Where is NYC's Open Data Law in the Administrative Code? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q10: How long can a sidewalk shed stay up? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q11: Which Charter sections deal with the sinking fund? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q14: How warm does my landlord have to keep my apartment in winter? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q13: Is it illegal to leave my car engine idling? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q15: Where is smoking banned in NYC? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q16: How many terms can a city council member serve? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q17: Who appoints the police commissioner? | `charter__search` | `charter__get_version` | wrong tool |
| mta Q08: Are any elevator or escalator outages scheduled at Jamaica-179 St? | `mta__get_accessibility_outages` | `mta__resolve_station` | wrong tool |
| mta Q09: Which elevators at Jamaica-179 St are out on September 28, 2026? | `mta__get_accessibility_outages` | `mta__resolve_station` | wrong tool |
| mta Q11: Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` | wrong tool |
| record Q01: When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `record__search_notices` | wrong tool |

## claude-sonnet-5-5, all servers

Run `2026-12-13T16-07-44__claude-sonnet-5-5__all.jsonl` on 2026-12-13, anthropic backend, model `claude-sonnet-5-5`, up to 1 turn(s).

This run predates a fix: the servers' own instructions were not in the system prompt, only their tool descriptions. Clients differ here (some pass server instructions to the model, some do not), but later runs include them, so compare with care.

Questions where the model called a tool on a different server than the question's: **3**.

| Question | Expected | Called | Result |
|---|---|---|---|
| openleg Q06: What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` | wrong tool |
| registry Q04: What joins to 311 by BBL? | `registry__find_joinable` | `registry__search_datasets` | wrong tool |
| registry Q05: rodent | `registry__search_datasets` | `council__search_legislation` | wrong tool |
| registry Q10*: Is the City of Albany's open data portal up? | `registry__list_sources_for_place or registry__check_source` | `registry__find_sources` | wrong tool |
| registry Q12*: What is Nassau County's Socrata domain? | `registry__how_to_query or registry__find_sources` | `registry__list_sources_for_place` | wrong tool |
| registry Q13: Suffolk County parcel data? | `registry__search_datasets` | `registry__find_sources` | wrong tool |
| registry Q11: How do I query NYC Council legislation? | `registry__how_to_query` | (no tool) | no tool |
| registry Q22: Statewide climate and weather station data | `registry__find_sources` | `registry__search_datasets` | wrong tool |
| registry Q27: How do I get NYC 311 service-request status? | `registry__how_to_query` | (no tool) | no tool |
| council Q03: Who held District 33 at the start of 2015? | `council__district_member` | `openleg__list_members` | wrong tool |
| council Q05: Who represented District 36 in March 2023? | `council__district_member` | `openleg__list_members` | wrong tool |
| council Q08: What is the status of Int 0349-2024, and which committee had it? | `council__get_matter` | `council__get_bill` | wrong tool |
| nyc311 Q08: How many 311 requests in Council District 1 are not closed yet, and what status are they in? | `nyc311__find_requests` | `nyc311__still_open` | wrong tool |
| nyc311 Q11: I smell gas in my building. Should I report it to 311? | `nyc311__how_to_report` | (no tool) | no tool |
| charter Q03*: What does the Charter say about the Uniform Land Use Review Procedure? | `charter__get_section or charter__search` | `charter__get_version` | wrong tool |
| charter Q09: What is the penalty for a sidewalk shed left up too long? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q11: Which Charter sections deal with the sinking fund? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q14: How warm does my landlord have to keep my apartment in winter? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q15: Where is smoking banned in NYC? | `charter__search` | `charter__get_version` | wrong tool |
| charter Q16: How many terms can a city council member serve? | `charter__search` | `charter__get_section` | wrong tool |
| charter Q17: Who appoints the police commissioner? | `charter__search` | `charter__get_section` | wrong tool |
| mta Q08: Are any elevator or escalator outages scheduled at Jamaica-179 St? | `mta__get_accessibility_outages` | `mta__resolve_station` | wrong tool |
| mta Q09: Which elevators at Jamaica-179 St are out on September 28, 2026? | `mta__get_accessibility_outages` | `mta__resolve_station` | wrong tool |
| mta Q11: Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` | wrong tool |
| record Q01: When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `record__search_notices` | wrong tool |

## claude-sonnet-5-5, one server

Run `2026-12-13T16-15-15__claude-sonnet-5-5__one.jsonl` on 2026-12-13, anthropic backend, model `claude-sonnet-5-5`, up to 3 turn(s).

This run predates a fix: the servers' own instructions were not in the system prompt, only their tool descriptions. Clients differ here (some pass server instructions to the model, some do not), but later runs include them, so compare with care.

| Question | Expected | Called | Result |
|---|---|---|---|
| openleg Q06: What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` → `openleg__get_law_section` → `openleg__search` | right after setup |
| registry Q10*: Is the City of Albany's open data portal up? | `registry__list_sources_for_place or registry__check_source` | `registry__find_sources` → `registry__check_source` | right after setup |
| registry Q11: How do I query NYC Council legislation? | `registry__how_to_query` | `registry__find_sources` → `registry__search_datasets` → `registry__how_to_query` → `registry__how_to_query` | right after setup |
| registry Q13: Suffolk County parcel data? | `registry__search_datasets` | `registry__list_sources_for_place` → `registry__search_datasets` | right after setup |
| registry Q04: What joins to 311 by BBL? | `registry__find_joinable` | `registry__search_datasets` → `registry__search_datasets` → `registry__find_joinable` | right after setup |
| registry Q22: Statewide climate and weather station data | `registry__find_sources` | `registry__search_datasets` → `registry__search_datasets` → `registry__find_sources` | right after setup |
| registry Q27: How do I get NYC 311 service-request status? | `registry__how_to_query` | `registry__search_datasets` → `registry__find_sources` | wrong tool |
| council Q11: How did the Finance Committee vote on Res 0551-2026? | `council__vote_breakdown` | `council__get_bill_history` → `council__vote_breakdown` | right after setup |
| nyc311 Q05: What has been reported to 311 at Jacob Riis Park in Queens? | `nyc311__address_history` | `nyc311__find_district` → `nyc311__address_history` | right after setup |
| nyc311 Q11: I smell gas in my building. Should I report it to 311? | `nyc311__how_to_report` | (no tool) | no tool |
| charter Q01*: Which Charter section sets up the Independent Budget Office? | `charter__search or charter__get_section` | `charter__get_version` → `charter__search` | right after setup |
| charter Q02*: Where is the City Administrative Procedure Act's rulemaking section in the Charter? | `charter__search or charter__get_section` | `charter__get_version` → `charter__search` | right after setup |
| charter Q03*: What does the Charter say about the Uniform Land Use Review Procedure? | `charter__get_section or charter__search` | `charter__get_version` → `charter__search` → `charter__get_section` | right after setup |
| charter Q04*: Which Charter section covers civilian complaints against police officers? | `charter__search or charter__get_section` | `charter__get_version` → `charter__search` | right after setup |
| charter Q05*: Which Charter section sets up community boards? | `charter__get_section or charter__search` | `charter__get_version` → `charter__search` → `charter__get_section` | right after setup |
| charter Q07: What are Chapter 1 and Chapter 2 of the Charter about? | `charter__get_title` | `charter__get_version` → `charter__get_title` → `charter__get_title` | right after setup |
| charter Q06*: Which Charter section creates the Office of Administrative Trials and Hearings? | `charter__search or charter__get_section` | `charter__get_version` → `charter__search` | right after setup |
| charter Q08: Where is NYC's Open Data Law in the Administrative Code? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q09: What is the penalty for a sidewalk shed left up too long? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q10: How long can a sidewalk shed stay up? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q11: Which Charter sections deal with the sinking fund? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q13: Is it illegal to leave my car engine idling? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q15: Where is smoking banned in NYC? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q16: How many terms can a city council member serve? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q17: Who appoints the police commissioner? | `charter__search` | `charter__get_version` → `charter__search` | right after setup |
| charter Q14: How warm does my landlord have to keep my apartment in winter? | `charter__search` | `charter__get_version` → `charter__get_section` | wrong tool |
| mta Q08: Are any elevator or escalator outages scheduled at Jamaica-179 St? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` → `mta__get_accessibility_outages` | right after setup |
| mta Q09: Which elevators at Jamaica-179 St are out on September 28, 2026? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | right after setup |
| mta Q11: Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | right after setup |
| record Q01: When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `record__search_notices` → `record__get_notices_by_agency` → `record__get_public_hearings` | right after setup |

## gary2.1-oak, one server

Run `2026-12-13T16-20-53__gary2.1-oak__one.jsonl` on 2026-12-13, openai backend, model `gary2.1-oak`, up to 3 turn(s).

This run predates a fix: the servers' own instructions were not in the system prompt, only their tool descriptions. Clients differ here (some pass server instructions to the model, some do not), but later runs include them, so compare with care.

| Question | Expected | Called | Result |
|---|---|---|---|
| openleg Q06: What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` → `openleg__search` → `openleg__list_laws` | wrong tool |
| registry Q04: What joins to 311 by BBL? | `registry__find_joinable` | `registry__search_datasets` → `registry__find_joinable` | right after setup |
| registry Q11: How do I query NYC Council legislation? | `registry__how_to_query` | `registry__find_sources` → `registry__find_sources` → `registry__how_to_query` → `registry__how_to_query` | right after setup |
| registry Q13: Suffolk County parcel data? | `registry__search_datasets` | `registry__list_sources_for_place` → `registry__search_datasets` | right after setup |
| registry Q27: How do I get NYC 311 service-request status? | `registry__how_to_query` | `registry__find_sources` → `registry__search_datasets` → `registry__how_to_query` → `registry__get_dataset_columns` | right after setup |
| nyc311 Q05: What has been reported to 311 at Jacob Riis Park in Queens? | `nyc311__address_history` | `nyc311__find_district` → `nyc311__find_district` → `nyc311__address_history` | right after setup |
| nyc311 Q11: I smell gas in my building. Should I report it to 311? | `nyc311__how_to_report` | (no tool) | no tool |
| charter Q07: What are Chapter 1 and Chapter 2 of the Charter about? | `charter__get_title` | `charter__list_titles` → `charter__get_title` → `charter__get_title` | right after setup |
| charter Q15: Where is smoking banned in NYC? | `charter__search` | `charter__get_version` → `charter__search` → `charter__search` | right after setup |
| checkbook Q04: Which registered revenue contracts were active in FY2025? | `checkbook__search_contracts` | `checkbook__about_data` → `checkbook__search_contracts` | right after setup |
| mta Q11: Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__resolve_station` → `mta__get_accessibility_outages` | right after setup |
| record Q01: When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `record__get_public_hearings` → `record__search_notices` → `record__get_notices_by_agency` | right after setup |
| record Q05: How many contract awards were published on November 17, 2026? | `record__get_notices_by_date_range` | `record__whats_changed` → `record__get_notices_by_date_range` | right after setup |

## Corrections

BetaNYC's evals were written to check each server's answers to scripted calls, not which tool an assistant picks. So in a few questions the scripted call already holds the answer (the section number, say). For these, this eval accepts the tool an assistant would have to use. Full entries, with what was checked and when: [corrections.json](corrections.json).

| Question | BetaNYC's expected tool | Also accepted | Why |
|---|---|---|---|
| charter Q01: Which Charter section sets up the Independent Budget Office? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 259', but the question asks which section it is: an assistant has to find the number first, which is what search is for. get_section stays accepted for an assistant that already knows the citation. |
| charter Q02: Where is the City Administrative Procedure Act's rulemaking section in the Charter? | `get_section` | `search` | BetaNYC's step calls get_section with citation '1043'; the question asks where the section is, so the number is the answer, not something the assistant is given. |
| charter Q04: Which Charter section covers civilian complaints against police officers? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 440'; the question asks which section, so the number has to be found first. |
| charter Q06: Which Charter section creates the Office of Administrative Trials and Hearings? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 1048'; the question asks which section, so the number has to be found first. |
| mta Q12: Where does the elevator outage information come from? | `get_accessibility_outages` | `about_data` | The MTA server's own instructions tell an assistant: 'When someone asks where an answer's data comes from ... call about_data.' BetaNYC's step calls get_accessibility_outages because its answer also carries a data_source field, which is what the step checks. Both answer the question; about_data is the one the server tells assistants to use. |
| openleg Q11: Search resolutions honoring firefighters. | `search` | `search_bills` | BetaNYC's step sends search a type that does not exist ('resolutions'), to check the server says so. For an assistant, search_bills is the direct tool: its description reads 'Search NYS bills and resolutions by keyword'. |
| registry Q02: What is the Socrata domain for state health data? | `how_to_query` | `find_sources` | find_sources returns each source's portal URL and platform family, which is the Socrata domain the question asks for. |
| registry Q10: Is the City of Albany's open data portal up? | `list_sources_for_place` | `check_source` | The question asks whether the portal is up. check_source is the registry's live check of one portal (after finding its source_id). |
| registry Q12: What is Nassau County's Socrata domain? | `how_to_query` | `find_sources` | Same as Q02: find_sources returns the portal URL and platform family, which is the domain. |
| registry Q14: What does Monroe County publish? | `find_sources` | `list_sources_for_place` | The question is about one place, and list_sources_for_place is described as 'Everything the registry knows for one New York place'. |
| registry Q21: Who owns this building? (landlord data) | `find_sources` | `search_datasets` | BetaNYC's step finds the JustFix 'Who Owns What' site as a source. The City's own owner data is a dataset, which search_datasets finds. |
| charter Q03: What does the Charter say about the Uniform Land Use Review Procedure? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 197-c'. The question names the procedure, not the section, so an assistant has to find the section first. |
| charter Q05: Which Charter section sets up community boards? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 2800'; the question asks which section, so the number has to be found first. |
| checkbook Q02: What contracts does Acme Consulting hold with the city? | `search_contracts` | `search_spending` | BetaNYC's step calls search_contracts with a vendor name to check that the server refuses it and points elsewhere. The server's own description tells assistants: 'To find contracts by vendor name: search_spending payee_name, then its contract_id.' |
| record Q12: Is the Department of Correction's elevator maintenance bid still open, and when is it due now? | `get_open_solicitations` | `search_notices` | BetaNYC's step answers from a recording made as if on 2026-05-26 (its asked_at). Asked live, that bid closed months ago and get_open_solicitations no longer lists it; search_notices finds the notice and its due date. |
| record Q13: On the morning of January 7, 2026, is the FDNY EMS dispatch software solicitation still open? | `get_open_solicitations` | `search_notices` | The question asks about the morning of January 7, 2026. get_open_solicitations lists only what is open now; BetaNYC's step answers from a recording frozen at that time. Asked live, search_notices finds the notice and its due date. |

Left out of the score:

| Question | Why |
|---|---|
| checkbook Q03: What contracts did the city sign with vendor 'Acme' (using the parameter name a model guesses)? | The question tests how the server handles a parameter name a model invents ('vendor', which once returned 5,755,099 unrelated rows, BetaNYC issue #19). It says so in its own text. It measures the server's guard, not tool choice. |

Every other question was read against the server's tool descriptions on 2026-12-13 and kept as BetaNYC wrote it. The ones that looked doubtful and were checked are listed under `kept_after_review` in corrections.json.
