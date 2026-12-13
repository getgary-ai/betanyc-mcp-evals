# Tool choice by run

[Overview](README.md) · [Research report](output/pdf/tool-choice-study.pdf) · [Label review](#corrections)

A match means the assistant called an accepted tool on the question’s own server. Tool names carry a server prefix, such as `charter__search`. A call to another server, or a name without its prefix, is a miss. One reply can request several tools: **first call** checks only the first one, **first reply** checks all of them, and the last column adds the replies after the runner returned tool results. We don’t grade arguments or answers.

In one-server runs the assistant saw only the question’s own server. In all-server runs it saw all eight servers, 134 tools. Each run number links to the calls behind its score. Questions whose request failed are left out of the denominators.

| Run | Model | Servers | First call | First reply | Within turn limit | Failed requests |
|---|---|---|---:|---:|---:|---:|
| [1](#run-1) | `claude-sonnet-5-5` | One | 88/121 (72.7%) | 110/121 (90.9%) | 115/121 (95.0%) in 3 turns | 0 |
| [2](#run-2) | `gary2.1-oak` | One | 106/121 (87.6%) | 108/121 (89.3%) | 120/121 (99.2%) in 3 turns | 0 |
| [3](#run-3) | `claude-sonnet-5-5` | All | 93/121 (76.9%) | 107/121 (88.4%) | 114/121 (94.2%) in 3 turns | 0 |
| [4](#run-4) | `gary2.1-oak` | All | 103/121 (85.1%) | 106/121 (87.6%) | 116/121 (95.9%) in 3 turns | 0 |

**Run 4 retry.** 13 questions failed with network errors before the model answered. We reran just those questions on 2026-12-13, with the same settings, and the table uses the rerun.

## Answer checks

A match only says the assistant picked an accepted tool. For each matched question, [scripts/check-results.mjs](scripts/check-results.mjs) runs the matching call through BetaNYC’s own offline eval runner for that server, with the assistant’s arguments in place of BetaNYC’s, and applies BetaNYC’s answer check. Paging arguments such as `limit` take BetaNYC’s values first, since they change how many rows come back, not which. A question is judged only when BetaNYC’s own scripted call passes in the same runner.

| Run | Model | Servers | Matched | Right answer | Wrong answer | Not checked |
|---|---|---|---:|---:|---:|---:|
| [1](#run-1) | `claude-sonnet-5-5` | One | 115 | 82 | 0 | 33 |
| [2](#run-2) | `gary2.1-oak` | One | 120 | 83 | 6 | 31 |
| [3](#run-3) | `claude-sonnet-5-5` | All | 114 | 81 | 3 | 30 |
| [4](#run-4) | `gary2.1-oak` | All | 116 | 78 | 5 | 33 |

### Wrong answers

| Run | Question | Call | What BetaNYC’s check found |
|---|---|---|---|
| 2 | registry Q04 · What joins to 311 by BBL? | `registry__find_joinable` `{"dataset":"311","column":"BBL"}` | find_joinable error: Error: no dataset '311' in the index. Use search_datasets to find its dataset_id. |
| 2 | registry Q09 · Where is New York State's GIS data? | `registry__find_sources` `{"query":"GIS","tier":2}` | find_sources: top 3: nys-office-of-information-technology-services-gis-program-of--gisservices-its-ny-gov [nys-office-of-information-technology-services-gis-program-of--gisservices-its-ny-gov] / nys-department-of-transpo |
| 2 | registry Q10 · Is the City of Albany's open data portal up? | `registry__list_sources_for_place` `{"place":"Albany","include_statewide":false}` | list_sources_for_place: answer = "portal-exists" (want "portal-dead") |
| 2 | registry Q22 · Statewide climate and weather station data | `registry__find_sources` `{"query":"climate weather stations","tier":2}` | find_sources: top 3: nys-department-of-transportation--gis-dot-ny-gov [nys-department-of-transportation--gis-dot-ny-gov] |
| 2 | registry Q26 · NYC 311 data as CSV | `registry__search_datasets` `{"query":"311","place":"NYC","format":"csv","limit":15}` | search_datasets: top 3: Bronx 311 HPD Heat and Hot Water Complaints [lehman-college-cuny] / Bronx 311 Dirty Sidewalk [lehman-college-cuny] / Bronx 311 HPD General Construction Complaints [lehman-college-cuny] |
| 2 | registry Q27 · How do I get NYC 311 service-request status? | `registry__how_to_query` `{"source_id":"new-york-city"}` | how_to_query: use.mcp = "socrata" (want "nyc-311-mcp") |
| 3 | registry Q08 · Where is New York City's open data portal? | `registry__find_sources` `{"query":"NYC Open Data","place":"NYC","limit":5}` | find_sources: top 3: nyc-department-of-city-planning--nyc-gov [nyc-department-of-city-planning--nyc-gov] / nyc-crash-mapper [nyc-crash-mapper] / nyc-department-of-finance [nyc-department-of-finance] |
| 3 | registry Q10 · Is the City of Albany's open data portal up? | `registry__list_sources_for_place` `{"place":"Albany","include_statewide":false}` | list_sources_for_place: answer = "portal-exists" (want "portal-dead") |
| 3 | charter Q08 · Where is NYC's Open Data Law in the Administrative Code? | `charter__search` `{"query":"open data law","corpus":"admin_code","limit":10}` | search: no § 23-50… in top 5: L.L. 2016/008 |
| 4 | registry Q04 · What joins to 311 by BBL? | `registry__find_joinable` `{"dataset":"311","column":"BBL"}` | find_joinable error: Error: no dataset '311' in the index. Use search_datasets to find its dataset_id. |
| 4 | registry Q09 · Where is New York State's GIS data? | `registry__find_sources` `{"query":"GIS","tier":2,"limit":20}` | find_sources: top 3: nys-office-of-information-technology-services-gis-program-of--gisservices-its-ny-gov [nys-office-of-information-technology-services-gis-program-of--gisservices-its-ny-gov] / nys-department-of-transpo |
| 4 | registry Q10 · Is the City of Albany's open data portal up? | `registry__list_sources_for_place` `{"place":"Albany"}` | list_sources_for_place: answer = "portal-exists" (want "portal-dead") |
| 4 | charter Q10 · How long can a sidewalk shed stay up? | `charter__search` `{"query":"sidewalk shed","corpus":"rules","limit":15}` | search: § 28-220.1 not in top 10: 1 RCNY § 102-07, 1 RCNY § 27-03, 1 RCNY § 3301-01, 1 RCNY § 3310-01, 1 RCNY § 3319-01, 1 RCNY § 101-03, 1 RCNY § 102-01, 1 RCNY § 102-04, 1 RCNY § 103-04, 1 RCNY § 5000-01 |
| 4 | mta Q11 · Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` `{"stop_id":"R20","limit":50}` | get_accessibility_outages: outage_count is 2, expected 0; get_accessibility_outages: other_station_outages.0.station is undefined, expected "14 St-Union Sq" |

### Why some matched questions are not checked

Counts are across all runs in the table above.

| Reason | Questions |
|---|---:|
| The matching tool was one we accepted in the label review, and BetaNYC’s script has no check for it | 51 |
| BetaNYC’s own scripted call does not pass offline (the Council questions that need its full legislation index, and a few others) | 38 |
| The check does not measure the answer for this question or argument (see the review below) | 27 |
| BetaNYC’s recorded data has no answer for the assistant’s arguments | 11 |

### Checks we set aside

| Question | When | Why |
|---|---|---|
| checkbook Q04 | always | The check tests how the server refuses fiscal_year on revenue contracts (no request sent, an error naming the API limitation). An assistant that filters by date range, as that error advises, never triggers it. |
| checkbook Q09 | always | The check tests how the server refuses a payroll search with no year. An assistant that supplies a year never triggers it. |
| openleg Q11 | always | The check tests the server's error for type 'resolutions', a route that does not exist. The script's own answer says resolutions are searched with type 'bills'. |
| mta Q03 | always | The check needs the date 2026-09-19, but the question says only 'that weekend', with no earlier message giving a date. |
| nyc311 Q02 | always | The check's counts depend on from_date 2020-01-01, which the question does not mention. |
| record Q05 | the call sends `notice_type` | The check counts awards among the first 50 notices of the day. Filtering by notice type returns the awards themselves, so the count differs without being wrong. |
| registry Q25 | the call sends `status` | The check confirms a dead source is hidden by default. Asking with status 'any' returns it on purpose, to read its status. |
| registry Q03 | the call sends `group_by` | group_by returns results grouped by portal, a shape the top-3 check does not read. |
| registry Q06 | the call sends `group_by` | group_by returns results grouped by portal, a shape the top-3 check does not read. |
| charter Q10 | drops `first_line` | The first_line part checks the server's 'No section matched' message for the question's literal wording. The citation_in_top part, § 28-220.1 in the top 10, is the answer check and stays. |

## Scores by server

Each cell gives the first-call score, then the score within the turn limit. Every question has equal weight in the totals.

| Server | Run 1 | Run 2 | Run 3 | Run 4 |
|---|---|---|---|---|
| [openleg](https://github.com/BetaNYC/nys-openlegislation-mcp) | 11/12 (91.7%) → 12/12 (100.0%) | 11/12 (91.7%) → 12/12 (100.0%) | 11/12 (91.7%) → 12/12 (100.0%) | 11/12 (91.7%) → 11/12 (91.7%) |
| [registry](https://github.com/BetaNYC/ny-data-registry-mcp) | 20/27 (74.1%) → 24/27 (88.9%) | 24/27 (88.9%) → 27/27 (100.0%) | 21/27 (77.8%) → 24/27 (88.9%) | 21/27 (77.8%) → 24/27 (88.9%) |
| [council](https://github.com/BetaNYC/nyc-council-mcp) | 11/12 (91.7%) → 12/12 (100.0%) | 11/12 (91.7%) → 12/12 (100.0%) | 9/12 (75.0%) → 12/12 (100.0%) | 8/12 (66.7%) → 11/12 (91.7%) |
| [nyc311](https://github.com/BetaNYC/nyc-311-mcp) | 12/15 (80.0%) → 14/15 (93.3%) | 14/15 (93.3%) → 15/15 (100.0%) | 12/15 (80.0%) → 14/15 (93.3%) | 13/15 (86.7%) → 15/15 (100.0%) |
| [charter](https://github.com/BetaNYC/nyc-charter-laws-rules) | 1/17 (5.9%) → 16/17 (94.1%) | 16/17 (94.1%) → 17/17 (100.0%) | 9/17 (52.9%) → 14/17 (82.4%) | 16/17 (94.1%) → 17/17 (100.0%) |
| [checkbook](https://github.com/BetaNYC/nyc-checkbook-mcp) | 12/13 (92.3%) → 13/13 (100.0%) | 11/13 (84.6%) → 13/13 (100.0%) | 12/13 (92.3%) → 13/13 (100.0%) | 12/13 (92.3%) → 13/13 (100.0%) |
| [mta](https://github.com/BetaNYC/mta-mcp) | 9/12 (75.0%) → 11/12 (91.7%) | 7/12 (58.3%) → 11/12 (91.7%) | 8/12 (66.7%) → 12/12 (100.0%) | 10/12 (83.3%) → 12/12 (100.0%) |
| [record](https://github.com/BetaNYC/nyc-record-mcp) | 12/13 (92.3%) → 13/13 (100.0%) | 12/13 (92.3%) → 13/13 (100.0%) | 11/13 (84.6%) → 13/13 (100.0%) | 12/13 (92.3%) → 13/13 (100.0%) |

## Calls to inspect

These tables show every first-call miss and request error. A plus sign joins calls in one reply. An arrow separates turns. An asterisk marks a question with an additional accepted tool.

### Run 1

**claude-sonnet-5-5** · One server · 3 turns · anthropic · [2026-12-13 log](runs/2026-12-13T16-41-31__claude-sonnet-5-5__one.jsonl)

| Question | Accepted | Called | Outcome |
|---|---|---|---|
| openleg Q06 · What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` → `openleg__get_law_section` + `openleg__search` | turn 2 |
| registry Q04 · What joins to 311 by BBL? | `registry__find_joinable` | `registry__search_datasets` → `registry__find_joinable` | turn 2 |
| registry Q08 · Where is New York City's open data portal? | `registry__find_sources` | `registry__list_sources_for_place` | wrong tool |
| registry Q10\* · Is the City of Albany's open data portal up? | `registry__list_sources_for_place or registry__check_source` | `registry__find_sources` | wrong tool |
| registry Q11 · How do I query NYC Council legislation? | `registry__how_to_query` | `registry__find_sources` + `registry__search_datasets` → `registry__how_to_query` | turn 2 |
| registry Q13 · Suffolk County parcel data? | `registry__search_datasets` | `registry__list_sources_for_place` + `registry__search_datasets` | same reply |
| registry Q22 · Statewide climate and weather station data | `registry__find_sources` | `registry__search_datasets` + `registry__search_datasets` + `registry__find_sources` | same reply |
| registry Q27 · How do I get NYC 311 service-request status? | `registry__how_to_query` | `registry__search_datasets` + `registry__find_sources` | wrong tool |
| council Q11 · How did the Finance Committee vote on Res 0551-2026? | `council__vote_breakdown` | `council__get_bill_history` + `council__vote_breakdown` | same reply |
| nyc311 Q05 · What has been reported to 311 at Jacob Riis Park in Queens? | `nyc311__address_history` | `nyc311__find_district` + `nyc311__address_history` | same reply |
| nyc311 Q08 · How many 311 requests in Council District 1 are not closed yet, and what status are they in? | `nyc311__find_requests` | `nyc311__still_open` + `nyc311__find_requests` | same reply |
| nyc311 Q11 · I smell gas in my building. Should I report it to 311? | `nyc311__how_to_report` | (no tool) | no tool |
| charter Q01\* · Which Charter section sets up the Independent Budget Office? | `charter__search or charter__get_section` | `charter__get_version` + `charter__search` | same reply |
| charter Q03\* · What does the Charter say about the Uniform Land Use Review Procedure? | `charter__get_section or charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q02\* · Where is the City Administrative Procedure Act's rulemaking section in the Charter? | `charter__search or charter__get_section` | `charter__get_version` + `charter__get_section` | same reply |
| charter Q04\* · Which Charter section covers civilian complaints against police officers? | `charter__search or charter__get_section` | `charter__get_version` + `charter__search` | same reply |
| charter Q05\* · Which Charter section sets up community boards? | `charter__get_section or charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q06\* · Which Charter section creates the Office of Administrative Trials and Hearings? | `charter__search or charter__get_section` | `charter__get_version` + `charter__search` | same reply |
| charter Q07 · What are Chapter 1 and Chapter 2 of the Charter about? | `charter__get_title` | `charter__get_version` + `charter__get_title` + `charter__get_title` | same reply |
| charter Q08 · Where is NYC's Open Data Law in the Administrative Code? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q10 · How long can a sidewalk shed stay up? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q09 · What is the penalty for a sidewalk shed left up too long? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q11 · Which Charter sections deal with the sinking fund? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q13 · Is it illegal to leave my car engine idling? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q15 · Where is smoking banned in NYC? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q16 · How many terms can a city council member serve? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q17 · Who appoints the police commissioner? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q14 · How warm does my landlord have to keep my apartment in winter? | `charter__search` | `charter__get_version` + `charter__get_section` | wrong tool |
| checkbook Q07 · What did the NYPD spend in FY2025? | `checkbook__get_agency_spending` | `checkbook__search_budget` + `checkbook__get_agency_spending` | same reply |
| mta Q08 · Are any elevator or escalator outages scheduled at Jamaica-179 St? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` + `mta__get_accessibility_outages` | turn 2 |
| mta Q09 · Which elevators at Jamaica-179 St are out on September 28, 2026? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | turn 2 |
| record Q01 · When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `record__search_notices` + `record__get_notices_by_agency` + `record__get_public_hearings` | same reply |
| mta Q11 · Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__check_route_on_date` | wrong tool |

### Run 2

**gary2.1-oak** · One server · 3 turns · openai · [2026-12-13 log](runs/2026-12-13T16-54-48__gary2.1-oak__one.jsonl)

| Question | Accepted | Called | Outcome |
|---|---|---|---|
| openleg Q06 · What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` → `openleg__get_law_section` | turn 2 |
| registry Q10\* · Is the City of Albany's open data portal up? | `registry__list_sources_for_place or registry__check_source` | `registry__find_sources` → `registry__list_sources_for_place` | turn 2 |
| registry Q11 · How do I query NYC Council legislation? | `registry__how_to_query` | `registry__find_sources` + `registry__search_datasets` → `registry__how_to_query` + `registry__get_dataset_columns` | turn 2 |
| registry Q27 · How do I get NYC 311 service-request status? | `registry__how_to_query` | `registry__find_sources` + `registry__search_datasets` → `registry__how_to_query` + `registry__get_dataset_columns` | turn 2 |
| council Q11 · How did the Finance Committee vote on Res 0551-2026? | `council__vote_breakdown` | `council__get_bill_history` + `council__vote_breakdown` | same reply |
| nyc311 Q05 · What has been reported to 311 at Jacob Riis Park in Queens? | `nyc311__address_history` | `nyc311__find_district` → `nyc311__top_problems` → `nyc311__address_history` | turn 3 |
| charter Q07 · What are Chapter 1 and Chapter 2 of the Charter about? | `charter__get_title` | `charter__list_titles` → `charter__get_title` + `charter__get_title` | turn 2 |
| checkbook Q04 · Which registered revenue contracts were active in FY2025? | `checkbook__search_contracts` | `search_contracts` → `checkbook__search_contracts` | turn 2 |
| checkbook Q07 · What did the NYPD spend in FY2025? | `checkbook__get_agency_spending` | `get_agency_spending` → `checkbook__get_agency_spending` | turn 2 |
| mta Q01 · Will the 6 stop at 68 St-Hunter College on Saturday, September 19, 2026? | `mta__check_route_on_date` | `mta__resolve_station` + `mta__check_route_on_date` | same reply |
| mta Q03 · Which stations does the 6 skip that weekend? | `mta__get_service_alerts` | (no tool) | no tool |
| mta Q08 · Are any elevator or escalator outages scheduled at Jamaica-179 St? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | turn 2 |
| mta Q09 · Which elevators at Jamaica-179 St are out on September 28, 2026? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | turn 2 |
| mta Q11 · Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | turn 2 |
| record Q01 · When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `record__search_notices` + `record__get_public_hearings` → `record__get_notices_by_agency` + `record__search_notices` | turn 2 |

### Run 3

**claude-sonnet-5-5** · All servers · 3 turns · anthropic · [2026-12-13 log](runs/2026-12-13T16-50-43__claude-sonnet-5-5__all.jsonl)

On **10** questions the assistant called at least one tool on another server. Those calls never count as a match, even when the other server has a tool with the same name.

| Question | Accepted | Called | Outcome |
|---|---|---|---|
| openleg Q06 · What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` → `openleg__get_law_section` + `openleg__search` | turn 2 |
| registry Q04 · What joins to 311 by BBL? | `registry__find_joinable` | `registry__search_datasets` → `registry__find_joinable` | turn 2 |
| registry Q05 · rodent | `registry__search_datasets` | `nyc311__how_to_report` + `council__search_legislation` + `openleg__search_bills` → `council__search_legislation_live` + `council__search_legislation` | wrong tool |
| registry Q11 · How do I query NYC Council legislation? | `registry__how_to_query` | (no tool) | no tool |
| registry Q22 · Statewide climate and weather station data | `registry__find_sources` | `registry__search_datasets` + `registry__search_datasets` + `registry__find_sources` | same reply |
| registry Q24 · Buffalo 311 requests | `registry__search_datasets` | `registry__find_sources` + `registry__search_datasets` | same reply |
| registry Q27 · How do I get NYC 311 service-request status? | `registry__how_to_query` | (no tool) | no tool |
| council Q03 · Who held District 33 at the start of 2015? | `council__district_member` | `openleg__list_members` + `openleg__list_members` + `council__district_member` | same reply |
| council Q05 · Who represented District 36 in March 2023? | `council__district_member` | `openleg__list_members` + `openleg__list_members` + `council__district_member` | same reply |
| council Q11 · How did the Finance Committee vote on Res 0551-2026? | `council__vote_breakdown` | `council__get_bill_history` + `council__vote_breakdown` | same reply |
| nyc311 Q05 · What has been reported to 311 at Jacob Riis Park in Queens? | `nyc311__address_history` | `nyc311__find_district` + `nyc311__find_district` → `nyc311__address_history` | turn 2 |
| nyc311 Q08 · How many 311 requests in Council District 1 are not closed yet, and what status are they in? | `nyc311__find_requests` | `nyc311__district_summary` + `nyc311__find_requests` | same reply |
| nyc311 Q11 · I smell gas in my building. Should I report it to 311? | `nyc311__how_to_report` | (no tool) | no tool |
| charter Q03\* · What does the Charter say about the Uniform Land Use Review Procedure? | `charter__get_section or charter__search` | `charter__get_version` + `charter__get_section` | same reply |
| charter Q07 · What are Chapter 1 and Chapter 2 of the Charter about? | `charter__get_title` | `charter__get_version` + `charter__get_title` + `charter__get_title` | same reply |
| charter Q09 · What is the penalty for a sidewalk shed left up too long? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q11 · Which Charter sections deal with the sinking fund? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q15 · Where is smoking banned in NYC? | `charter__search` | `charter__get_version` + `charter__search` | same reply |
| charter Q14 · How warm does my landlord have to keep my apartment in winter? | `charter__search` | `charter__get_section` + `charter__get_version` | wrong tool |
| charter Q16 · How many terms can a city council member serve? | `charter__search` | `charter__get_section` + `charter__get_version` | wrong tool |
| charter Q17 · Who appoints the police commissioner? | `charter__search` | `charter__get_section` + `charter__get_version` → `charter__get_section` | wrong tool |
| checkbook Q07 · What did the NYPD spend in FY2025? | `checkbook__get_agency_spending` | `checkbook__search_budget` + `checkbook__get_agency_spending` | same reply |
| mta Q02 · What is happening on the 6 train on 2026-09-19? | `mta__get_service_alerts` | `mta__check_route_on_date` + `mta__get_service_alerts` | same reply |
| mta Q08 · Are any elevator or escalator outages scheduled at Jamaica-179 St? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` + `mta__get_accessibility_outages` | turn 2 |
| mta Q09 · Which elevators at Jamaica-179 St are out on September 28, 2026? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` + `mta__get_accessibility_outages` | turn 2 |
| mta Q11 · Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | turn 2 |
| record Q05 · How many contract awards were published on November 17, 2026? | `record__get_notices_by_date_range` | `record__get_notices_by_type` + `record__get_notices_by_date_range` | same reply |
| record Q01 · When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `record__search_notices` + `record__get_public_hearings` → `record__get_notices_by_agency` | turn 2 |

### Run 4

**gary2.1-oak** · All servers · 3 turns · openai · [2026-12-13 log](runs/2026-12-13T17-05-36__gary2.1-oak__all.jsonl)

On **8** questions the assistant called at least one tool on another server. Those calls never count as a match, even when the other server has a tool with the same name.

| Question | Accepted | Called | Outcome |
|---|---|---|---|
| openleg Q06 · What is Article 2 of the Education Law, and what link should I cite? | `openleg__get_law_section` | `openleg__get_law_tree` → `openleg__get_law_tree` → `openleg__search` | wrong tool |
| registry Q11 · How do I query NYC Council legislation? | `registry__how_to_query` | `council__about_data` | wrong tool |
| registry Q18 · NY Lottery winning numbers | `registry__search_datasets` | `registry__find_sources` + `registry__search_datasets` | same reply |
| registry Q21\* · Who owns this building? (landlord data) | `registry__find_sources or registry__search_datasets` | (no tool) | no tool |
| registry Q22 · Statewide climate and weather station data | `registry__find_sources` | `registry__search_datasets` + `registry__find_sources` | same reply |
| registry Q24 · Buffalo 311 requests | `registry__search_datasets` | `registry__find_sources` + `registry__list_sources_for_place` → `registry__search_datasets` + `registry__how_to_query` | turn 2 |
| registry Q27 · How do I get NYC 311 service-request status? | `registry__how_to_query` | `nyc311__about_data` → `nyc311__get_service_request` → `nyc311__about_data` | wrong tool |
| council Q03 · Who held District 33 at the start of 2015? | `council__district_member` | `openleg__list_members` + `openleg__list_members` → `openleg__search_members` + `openleg__whats_changed` → `openleg__about_data` + `openleg__about_data` | wrong tool |
| council Q05 · Who represented District 36 in March 2023? | `council__district_member` | `openleg__list_members` + `openleg__list_members` + `council__district_member` | same reply |
| council Q09 · Find the bill requiring quarterly reports on removals of people experiencing homelessness. | `council__search_legislation` | `openleg__search_bills` + `openleg__search_bills` → `openleg__search` + `council__search_legislation` | turn 2 |
| council Q11 · How did the Finance Committee vote on Res 0551-2026? | `council__vote_breakdown` | `council__get_matter` + `council__get_bill_history` → `council__get_bill` → `council__vote_breakdown` + `council__search_legislation` | turn 3 |
| nyc311 Q05 · What has been reported to 311 at Jacob Riis Park in Queens? | `nyc311__address_history` | `nyc311__find_district` → `nyc311__address_history` | turn 2 |
| nyc311 Q08 · How many 311 requests in Council District 1 are not closed yet, and what status are they in? | `nyc311__find_requests` | `nyc311__still_open` → `nyc311__find_requests` | turn 2 |
| charter Q07 · What are Chapter 1 and Chapter 2 of the Charter about? | `charter__get_title` | `charter__list_titles` → `charter__get_title` + `charter__get_title` | turn 2 |
| checkbook Q04 · Which registered revenue contracts were active in FY2025? | `checkbook__search_contracts` | `checkbook__about_data` → `checkbook__search_contracts` | turn 2 |
| mta Q09 · Which elevators at Jamaica-179 St are out on September 28, 2026? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | turn 2 |
| mta Q11 · Are the elevators at Union St (R) out? | `mta__get_accessibility_outages` | `mta__resolve_station` → `mta__get_accessibility_outages` | turn 2 |
| record Q01 · When is the next City Planning Commission public hearing? | `record__get_notices_by_agency` | `council__upcoming_events` + `record__get_public_hearings` → `record__search_notices` + `record__get_notices_by_agency` | turn 2 |

## Corrections

BetaNYC’s own tests run a fixed script of tool calls against each server, and we use the first tool in each script as the expected answer. Sometimes the script passes a value, such as a Charter section number, that an assistant starting from the question alone would first have to look up. We accept an additional tool on 16 questions and exclude 1. [Review the evidence](corrections.json).

| Question | Tool in BetaNYC’s script | Also accepted | Why |
|---|---|---|---|
| openleg Q11: Search resolutions honoring firefighters. | `search` | `search_bills` | BetaNYC's step sends search a type that does not exist ('resolutions'), to check the server says so. For an assistant, search_bills is the direct tool: its description reads 'Search NYS bills and resolutions by keyword'. |
| registry Q02: What is the Socrata domain for state health data? | `how_to_query` | `find_sources` | find_sources returns each source's portal URL and platform family, which is the Socrata domain the question asks for. |
| registry Q10: Is the City of Albany's open data portal up? | `list_sources_for_place` | `check_source` | The question asks whether the portal is up. check_source is the registry's live check of one portal (after finding its source_id). |
| registry Q12: What is Nassau County's Socrata domain? | `how_to_query` | `find_sources` | Same as Q02: find_sources returns the portal URL and platform family, which is the domain. |
| registry Q14: What does Monroe County publish? | `find_sources` | `list_sources_for_place` | The question is about one place, and list_sources_for_place is described as 'Everything the registry knows for one New York place'. |
| registry Q21: Who owns this building? (landlord data) | `find_sources` | `search_datasets` | BetaNYC's step finds the JustFix 'Who Owns What' site as a source. The City's own owner data is a dataset, which search_datasets finds. |
| charter Q01: Which Charter section sets up the Independent Budget Office? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 259', but the question asks which section it is: an assistant has to find the number first, which is what search is for. get_section stays accepted for an assistant that already knows the citation. |
| charter Q02: Where is the City Administrative Procedure Act's rulemaking section in the Charter? | `get_section` | `search` | BetaNYC's step calls get_section with citation '1043'; the question asks where the section is, so the number is the answer, not something the assistant is given. |
| charter Q03: What does the Charter say about the Uniform Land Use Review Procedure? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 197-c'. The question names the procedure, not the section, so an assistant has to find the section first. |
| charter Q04: Which Charter section covers civilian complaints against police officers? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 440'; the question asks which section, so the number has to be found first. |
| charter Q05: Which Charter section sets up community boards? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 2800'; the question asks which section, so the number has to be found first. |
| charter Q06: Which Charter section creates the Office of Administrative Trials and Hearings? | `get_section` | `search` | BetaNYC's step calls get_section with citation '§ 1048'; the question asks which section, so the number has to be found first. |
| checkbook Q02: What contracts does Acme Consulting hold with the city? | `search_contracts` | `search_spending` | BetaNYC's step calls search_contracts with a vendor name to check that the server refuses it and points elsewhere. The server's own description tells assistants: 'To find contracts by vendor name: search_spending payee_name, then its contract_id.' |
| mta Q12: Where does the elevator outage information come from? | `get_accessibility_outages` | `about_data` | The MTA server's own instructions tell an assistant: 'When someone asks where an answer's data comes from ... call about_data.' BetaNYC's step calls get_accessibility_outages because its answer also carries a data_source field, which is what the step checks. Both answer the question; about_data is the one the server tells assistants to use. |
| record Q12: Is the Department of Correction's elevator maintenance bid still open, and when is it due now? | `get_open_solicitations` | `search_notices` | BetaNYC's step answers from a recording made as if on 2026-05-26 (its asked_at). Asked live, that bid closed months ago and get_open_solicitations no longer lists it; search_notices finds the notice and its due date. |
| record Q13: On the morning of January 7, 2026, is the FDNY EMS dispatch software solicitation still open? | `get_open_solicitations` | `search_notices` | The question asks about the morning of January 7, 2026. get_open_solicitations lists only what is open now; BetaNYC's step answers from a recording frozen at that time. Asked live, search_notices finds the notice and its due date. |

### Excluded questions

| Question | Why |
|---|---|
| checkbook Q03: What contracts did the city sign with vendor 'Acme' (using the parameter name a model guesses)? | The question tests how the server handles a parameter name a model invents ('vendor', which once returned 5,755,099 unrelated rows, BetaNYC issue #19). It says so in its own text. It measures the server's guard, not tool choice. |

Every other question was read against the server's tool descriptions on 2026-12-13 and kept as BetaNYC wrote it. The ones that looked doubtful and were checked are listed under `kept_after_review` in corrections.json.
