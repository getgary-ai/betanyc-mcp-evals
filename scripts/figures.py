"""Build the brief, the study and the README charts from the published runs.

The pages are HTML with SVG charts, printed to PDF by headless Chrome. The README charts are the same SVG, printed
and rasterized by Poppler's pdftoppm. Needs Python 3.10+, Node.js, Google Chrome (or set CHROME) and pdftoppm.
"""
from collections import Counter
from hashlib import sha256
from html import escape as esc
import json
import os
from pathlib import Path
import shutil
from subprocess import check_output, run
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output"
REPO = "https://github.com/getgary-ai/betanyc-mcp-evals"
SOURCE = f"{REPO}/blob/main/"
# The words interpret specific recorded calls. Stop for editorial review if regrading, editing a log, rerunning the
# answer checks or changing the corpus would invalidate this edition.
raw = check_output(["node", "scripts/report.mjs", "--published", "--json"], cwd=ROOT)
if sha256(raw).hexdigest() != "bf57ec5dae8acb4f1aeac22acd07deaf1a735191b40065e5cc4fd1403523c223":
    raise ValueError("Publication inputs changed. Review the dated analysis before rebuilding.")
data = json.loads(raw)
catalog = {s["id"]: s for s in data["catalog"]}
claude, gary, claude_all, gary_all = data["runs"]
names = dict(openleg="State legislation", registry="Data registry", council="City Council",
             nyc311="NYC 311", charter="Charter and laws", checkbook="Checkbook NYC",
             mta="MTA", record="City Record")
MTA = "https://github.com/BetaNYC/mta-mcp/blob/7393dd8761eef621fe7cbb5ce39c88c3f282a012/eval/questions.json#L285-L309"
ISSUE = "https://github.com/BetaNYC/nys-openlegislation-mcp/issues/132"


# ---- numbers -----------------------------------------------------------------------------------------------------
def stage(r):
    """0 first call, 1 later in the first reply, 2 or 3 a later reply, 4 no match, None an error."""
    if r["result"] == "error":
        return None
    if r["first"] == "right":
        return 0
    return r["matchTurn"] or 4


def index(record):
    return {(r["server"], r["id"]): stage(r) for r in record["rows"]}


def scores(record):
    c = Counter(index(record).values())
    return c[0], c[0] + c[1], c[0] + c[1] + c[2] + c[3]


def answers(record):
    counts = Counter(r["resultCheck"]["status"] for r in record["rows"] if r.get("resultCheck"))
    return counts["right_result"], counts["wrong_result"], counts["not_checked"]


def first_call_misses(record, sid):
    return sum(1 for (s, _), k in index(record).items() if s == sid and k not in (0, None))


def questions_on(sid):
    return sum(1 for (s, _), k in index(claude).items() if s == sid and k is not None)


# (record, model, servers loaded). The model keys the colour and the mark.
RUNS = [(claude, "claude", "One server"), (gary, "gary", "One server"),
        (claude_all, "claude", "All eight"), (gary_all, "gary", "All eight")]
MODEL = {"claude": "Claude Sonnet 5.5", "gary": "Gary 2.1 Oak"}
N = len(claude["rows"])

# What each failing call did, read from result-checks.json. The keys must equal the failing set, so a change in the
# answer checks stops the build for a new review.
WRONG = {
    ("registry", "Q04"): ("What joins to 311 by BBL?", "Sent “311” as the dataset ID without looking it up. The server returned an error."),
    ("registry", "Q08"): ("Where is New York City’s open data portal?", "Searched “NYC Open Data”. NYC’s portal was not in the top three."),
    ("registry", "Q09"): ("Where is New York State’s GIS data?", "Added a tier 2 filter. data.gis.ny.gov was not in the top three."),
    ("registry", "Q10"): ("Is the City of Albany’s open data portal up?", "Asked about “Albany”, not “City of Albany”, and was told a portal exists."),
    ("registry", "Q22"): ("Statewide climate and weather station data", "Added a tier 2 filter. Cornell’s climate center was not in the top three."),
    ("registry", "Q26"): ("NYC 311 data as CSV", "Searched “311”. The top three were Bronx data sets on a CUNY portal."),
    ("registry", "Q27"): ("How do I get NYC 311 service-request status?", "Asked about NYC’s data portal and was pointed to Socrata, not the 311 server."),
    ("charter", "Q08"): ("Where is NYC’s Open Data Law in the Administrative Code?", "Searched “open data law”. No § 23-50x section was in the top five."),
    ("charter", "Q10"): ("How long can a sidewalk shed stay up?", "Searched agency rules only. Admin Code § 28-220.1 was not in the top ten."),
    ("mta", "Q11"): ("Are the elevators at Union St (R) out?", "Sent stop R20, 14 St–Union Sq, in place of R32."),
}


def wrong_rows():
    found = {}
    for record, model, servers in RUNS:
        for r in record["rows"]:
            if r.get("resultCheck", {}).get("status") == "wrong_result":
                found.setdefault((r["server"], r["id"]), []).append((model, servers))
    if set(found) != set(WRONG):
        raise ValueError(f"Wrong answers changed: {sorted(set(found) ^ set(WRONG))}. Review the answer-check section.")
    order = list(catalog)
    return sorted(found.items(), key=lambda kv: (order.index(kv[0][0]), kv[0][1]))


def not_checked_counts():
    reasons = Counter()
    for record, _, _ in RUNS:
        for r in record["rows"]:
            check = r.get("resultCheck")
            if check and check["status"] == "not_checked":
                why = check["reason"]
                reasons["tool" if why.startswith("BetaNYC's script has no") else
                        "offline" if why.startswith("BetaNYC's scripted call") else
                        "data" if why.startswith("BetaNYC has no recorded") else "rule"] += 1
    return reasons


# ---- charts: plain SVG, text in ink, colour only for the model ---------------------------------------------------
W = 720
INK, MUTED, GRID, PAPER = "#1c1c1c", "#5a5a5a", "#d6d6d6", "#ffffff"
MID, LIGHT = "#8c8c8c", "#c9c9c9"
# Claude and Gary take slots 0 and 4 of the benchmark report's palette, validated as a set for protan and deutan readers.
COLOUR = {"claude": "#2a78d6", "gary": "#c2410c"}
FONT = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif"


def svg(h, body):
    return (f'<svg viewBox="0 0 {W} {h:.0f}" xmlns="http://www.w3.org/2000/svg" role="img" '
            f'style="width:100%;height:auto;{FONT}">{body}</svg>')


def text(x, y, s, size=10, anchor="start", fill=INK, weight="normal"):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" fill="{fill}" '
            f'font-weight="{weight}">{esc(str(s))}</text>')


def line(x1, y1, x2, y2, stroke=GRID, w=1):
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{w}"/>'


def mark(x, y, model, r=4.4):
    """Claude a circle, Gary a triangle pointing down, so the two are told apart without colour."""
    col = COLOUR[model]
    if model == "claude":
        return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{col}"/>'
    d = r * 1.2
    return f'<path d="M{x - d:.1f} {y - d * 0.8:.1f} H{x + d:.1f} L{x:.1f} {y + d:.1f} Z" fill="{col}"/>'


def segment(x, y, w, fill, dashed=False, h=15):
    if w <= 0:
        return ""
    if dashed:
        return (f'<rect x="{x + 1:.1f}" y="{y:.1f}" width="{max(w - 2, 1):.1f}" height="{h}" rx="2" fill="{PAPER}" '
                f'stroke="{MUTED}" stroke-width="1" stroke-dasharray="3 2"/>')
    return f'<rect x="{x + 1:.1f}" y="{y:.1f}" width="{max(w - 2, 1):.1f}" height="{h}" rx="2" fill="{fill}"/>'


def key(items, y, x=0):
    out = []
    for label, fill, dashed in items:
        st = f' stroke="{MUTED}" stroke-width="1" stroke-dasharray="3 2"' if dashed else ""
        out.append(f'<rect x="{x}" y="{y - 10}" width="14" height="12" rx="2" fill="{fill}"{st}/>' + text(x + 20, y, label, 9.6))
        x += 36 + len(label) * 5.1
    return "".join(out)


def model_key(y, x=0):
    out = []
    for model in ("claude", "gary"):
        out.append(mark(x + 5, y - 4, model) + text(x + 15, y, MODEL[model], 9.6))
        x += 30 + len(MODEL[model]) * 5.4
    return "".join(out)


def stacked(rows, items, columns, axis_label, top=34, rh=24, gap=10):
    """One row per run, in the four-run order. rows: [(model, servers, [segment counts], [column values])]."""
    x0, x1 = 200, 490
    sx = lambda v: x0 + v / N * (x1 - x0)
    cx = [540 + 66 * i for i in range(len(columns))]
    ys, y = [], top
    for i in range(len(rows)):
        if i == 2:
            y += gap
        ys.append(y)
        y += rh
    bottom = y
    out = []
    for name, x in zip(columns, cx):
        for i, part in enumerate(name.split("\n")):
            out.append(text(x, top - 18 + 11 * i, part, 8.8, "end", MUTED, "600"))
    for v in (0, 20, 40, 60, 80, 100, 120):
        out.append(line(sx(v), top - 4, sx(v), bottom) + text(sx(v), bottom + 14, v, 9, "middle", MUTED))
    out.append(text((x0 + x1) / 2, bottom + 29, axis_label, 9, "middle", MUTED))
    for (model, servers, counts, values), y in zip(rows, ys):
        out.append(mark(6, y + 8, model) + text(16, y + 12, MODEL[model], 10.5, weight="600")
                   + text(128, y + 12, servers, 9.6, fill=MUTED))
        x = x0
        for (label, fill, dashed), n in zip(items, counts):
            w = sx(n) - x0
            out.append(segment(x, y + 1, w, fill, dashed))
            if not dashed and w > 22:
                out.append(text(x + w / 2, y + 12.2, n, 9, "middle", PAPER if fill in (INK, MID) else INK, "600"))
            x += w
        for v, x in zip(values, cx):
            out.append(text(x, y + 12.2, v, 10, "end"))
    out.append(key(items, bottom + 54))
    return svg(bottom + 62, "".join(out))


STAGES = [("first call", INK, False), ("later in the first reply", MID, False),
          ("reply 2 or 3", LIGHT, False), ("no match", PAPER, True)]


def stages_chart():
    rows = []
    for record, model, servers in RUNS:
        c = Counter(index(record).values())
        rows.append((model, servers, [c[0], c[1], c[2] + c[3], c[4]], scores(record)))
    return stacked(rows, STAGES, ["First\ncall", "First\nreply", "Within\n3 replies"], f"questions, of {N}")


ANSWERS = [("right answer", MID, False), ("wrong answer", INK, False), ("not checked", PAPER, True)]


def answers_chart():
    rows = [(model, servers, answers(record), answers(record)) for record, model, servers in RUNS]
    return stacked(rows, ANSWERS, ["Right", "Wrong", "Not\nchecked"], "questions where the assistant called an accepted tool")


def misses_chart():
    x0, x1, top, bar = 150, 560, 34, 7
    sx = lambda v: x0 + v / 18 * (x1 - x0)
    out, ys, y = [model_key(10)], [], top
    for _ in catalog:
        ys.append(y)
        y += 2 * bar + 11
    bottom = y - 6
    for v in (0, 3, 6, 9, 12, 15, 18):
        out.append(line(sx(v), top - 4, sx(v), bottom) + text(sx(v), bottom + 14, v, 9, "middle", MUTED))
    out.append(text((x0 + x1) / 2, bottom + 29, "questions where the first tool requested was not an accepted one", 9, "middle", MUTED))
    for sid, y in zip(catalog, ys):
        out.append(text(0, y + 7, names[sid], 10.5, weight="600") + text(0, y + 18, f"{questions_on(sid)} questions", 9, fill=MUTED))
        for j, (record, model) in enumerate([(claude, "claude"), (gary, "gary")]):
            n = first_call_misses(record, sid)
            yy = y + j * (bar + 2)
            if n:
                out.append(f'<rect x="{sx(0):.1f}" y="{yy:.1f}" width="{sx(n) - sx(0):.1f}" height="{bar}" rx="1.5" fill="{COLOUR[model]}"/>')
            out.append(text(sx(n) + 5, yy + bar - 0.5, n, 9.2))
    return svg(bottom + 36, "".join(out))


# ---- pages ---------------------------------------------------------------------------------------------------------
CSS = (ROOT / "scripts" / "page.css").read_text()


def link(href, label):
    return f'<a href="{esc(href)}">{label}</a>'


def src(path, label):
    return link(SOURCE + path, label)


def figure(n, title, chart, how):
    return (f'<figure><div class="ft">Figure {n}. {title}</div>{chart}'
            f'<figcaption><b>How to read it.</b> {how}</figcaption></figure>')


def table(head, rows, numeric=(), cls=""):
    th = "".join(f'<th class="{"n" if i in numeric else ""}">{h}</th>' for i, h in enumerate(head))
    body = ""
    for row in rows:
        gap = row and row[0] == "GAP"
        row = row[1:] if gap else row
        body += (f'<tr class="gap">' if gap else "<tr>") + "".join(
            f'<td class="{"n" if i in numeric else ""}">{v}</td>' for i, v in enumerate(row)) + "</tr>"
    return f'<table class="{cls}"><thead><tr>{th}</tr></thead><tbody>{body}</tbody></table>'


def who(model, servers=""):
    return f'<b>{MODEL[model]}</b>' + (f' <span class="q">{servers.lower()}</span>' if servers else "")


def score_table():
    rows = []
    for i, (record, model, servers) in enumerate(RUNS):
        row = [who(model, servers), *scores(record), answers(record)[1]]
        rows.append(["GAP", *row] if i == 2 else row)
    return table(["Assistant and servers loaded", "First call", "First reply", "Within 3 replies", "Matched, wrong answer"],
                 rows, numeric=(1, 2, 3, 4))


def page_html(title, body):
    css = CSS.replace("{{FOOTER}}", "Tool choice on BetaNYC’s MCP servers · Gary AI, not affiliated with BetaNYC")
    return (f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title>'
            f'<style>{css}</style></head><body>{body}</body></html>')


def head(sub, meta):
    return f'<h1>Tool choice on BetaNYC’s MCP servers</h1><p class="sub">{sub}</p><p class="meta">{meta}</p>'


META = "Gary AI · runs of 13 December 2026 · Not affiliated with BetaNYC"
C1, G1, CA, GA = (scores(r) for r in (claude, gary, claude_all, gary_all))
WC1, WG1, WCA, WGA = (answers(r)[1] for r in (claude, gary, claude_all, gary_all))
STAGES_HOW = ("Each bar is one run of the 121 questions. Black counts the questions where the first tool the assistant requested "
              "was an accepted one. Dark grey adds those where an accepted tool came later in that same reply, and light grey "
              "those where it came after the assistant had seen tool results, in reply 2 or 3. Dashed is no match. The columns "
              "on the right are the running totals.")


def brief():
    body = head("Which tool does an AI assistant call for a BetaNYC test question? Claude Sonnet 5.5 and Gary 2.1 Oak on 121 questions.", META)
    body += (f"<p>BetaNYC’s eight MCP servers give AI assistants 134 tools for New York City and State data. BetaNYC’s tests check "
             f"what each tool returns for a scripted call, and BetaNYC has {link(ISSUE, 'asked for tests')} of whether an assistant "
             "picks that tool from the question alone. We asked 121 of the questions to Claude Sonnet 5.5 and to Gary 2.1 Oak, Gary "
             "AI’s own model, once with only the question’s own server loaded and once with all eight.</p>")
    body += figure(1, "When each run first called an accepted tool", stages_chart(), STAGES_HOW)
    body += (f"<p><b>First call or first reply.</b> With one server loaded, Gary led by {G1[0] - C1[0]} on the first call, and Claude "
             f"led by {C1[1] - G1[1]} by the end of that reply. The Charter server tells assistants to call <code>get_version</code> "
             "before answering legal questions. Claude did, and requested the search in the same reply.</p>")
    body += (f"<p><b>Right tool, wrong answer.</b> We also ran each matching call through BetaNYC’s own answer check. It failed {WC1} "
             f"of Claude’s matches with one server loaded and {WCA} with all eight, and {WG1} and {WGA} of Gary’s. Asked about "
             "elevators at Union St (R), Gary called the right tool for Union Square.</p>")
    body += (f'<p class="tn after">The {link(SOURCE + "output/pdf/tool-choice-study.pdf", "study")} has the method, every wrong answer '
             f'and the limits. Scores and call logs are in {src("RESULTS.md", "RESULTS.md")}.</p>')
    return page_html("Tool choice on BetaNYC’s MCP servers | Gary AI brief", body)


def study():
    reasons = not_checked_counts()
    misses = {m: sum(first_call_misses(r, sid) for sid in catalog) for r, m in [(claude, "claude"), (gary, "gary")]}
    same = {m: Counter(index(r).values())[1] for r, m in [(claude, "claude"), (gary, "gary")]}
    body = head("Claude Sonnet 5.5 and Gary 2.1 Oak on 121 of BetaNYC’s test questions, with one server loaded and with all eight",
                META + " · Methods and limits are in section 6")

    body += '<h2 class="first">1. Summary</h2>'
    body += ("<p>BetaNYC, a New York civic-technology nonprofit, publishes eight Model Context Protocol (MCP) servers that let AI "
             "assistants look up City and State data, including legislation, 311 requests, the City Charter, subway elevator "
             "outages and city spending, with 134 tools between them. BetaNYC’s tests check that each tool returns the right data "
             "for a scripted call. They do not check whether an assistant that sees only the question calls that tool, and BetaNYC "
             f"has {link(ISSUE, 'asked for that kind of test')}.</p>")
    body += ("<p>Gary AI asked 121 of BetaNYC’s test questions to Claude Sonnet 5.5 and to Gary 2.1 Oak, Gary AI’s own model, once "
             "with only the question’s server loaded and once with all eight. We scored the tool each assistant called, then ran each "
             "matching call through BetaNYC’s own answer check. BetaNYC was not involved.</p>")
    body += score_table()
    body += (f"<p><b>Tool choice.</b> Within three replies, Claude matched {C1[2]} questions and Gary {G1[2]} with one server loaded, "
             f"and {CA[2]} and {GA[2]} with all eight. Gary led by {G1[0] - C1[0]} on the first call and Claude by {C1[1] - G1[1]} by "
             "the end of that reply, because the Charter server asks assistants to call <code>get_version</code> first.</p>")
    body += (f"<p><b>Answers.</b> BetaNYC’s answer checks failed {WC1} of Claude’s matches with one server and {WCA} with all eight, "
             f"and {WG1} and {WGA} of Gary’s. Most were on the data registry. One was Gary asking about Union Square for elevators at "
             "Union St.</p>")
    body += ("<p><b>Recommendations.</b> A next version of these tests could run BetaNYC’s answer checks on every matching call, as "
             "section 5 does, and report first-reply scores beside first-call scores. Questions such as “Who held District 33?” "
             "could name the jurisdiction.</p>")

    body += '<h2>2. First call and first reply</h2>'
    body += ("<p>A match means the assistant called an accepted tool on the question’s own server. One reply can request several "
             "tools, so a match can come first, later in the same reply, or in a later reply after the assistant has seen tool "
             "results. The runner allows three replies.</p>")
    body += figure(1, "When each run first called an accepted tool", stages_chart(), STAGES_HOW)
    body += (f"<p>With one server loaded, Gary matched {G1[0] - C1[0]} more questions on the first call. By the end of that reply "
             f"Claude had matched {C1[1] - G1[1]} more than Gary. Claude requested an accepted tool later in the same reply on "
             f"{same['claude']} of its {misses['claude']} first-call misses. Gary did so on {same['gary']} of {misses['gary']} and "
             "found most of the rest in later replies.</p>")

    body += '<h2>3. Where the first-call misses are</h2>'
    body += figure(2, "First-call misses by server, one server loaded", misses_chart(),
                   "Each pair of bars is one server: the number of its questions on which the first tool the assistant requested "
                   "was not an accepted one. Checkbook Q03 is excluded. Most of Claude’s are on the Charter server.")
    body += (f"<p>The {src('snapshots/charter.json', 'Charter server’s instructions')} tell assistants to call "
             "<code>get_version</code> before answering legal questions. On 15 of its 17 questions Claude did, and requested an "
             "accepted tool in the same reply. The first-call score counts each of those as a miss, so on this server it penalizes "
             "an assistant for following the server’s instructions.</p>")

    body += '<h2>4. Two call sequences</h2>'
    body += (f"<p>Both examples come from the runs with all eight servers loaded. {link(MTA, 'MTA question 11')} asks “Are the "
             "elevators at Union St (R) out?” Both models looked up a station, then asked for elevator outages.</p>")
    rows = []
    for record, model in [(claude_all, "claude"), (gary_all, "gary")]:
        row = next(r for r in record["rows"] if r["server"] == "mta" and r["id"] == "Q11")
        lookup, outage = row["path"]
        stop = outage["args"]["stop_id"]
        rows.append([who(model), f"“{esc(lookup['args']['query'])}”", f"<code>{stop}</code>",
                     {"R32": "Union St", "R20": "14 St–Union Sq"}[stop], "Match" if row["matchTurn"] else "Miss",
                     {"right_result": "Right", "wrong_result": "Wrong"}[row["resultCheck"]["status"]]])
    body += table(["Assistant", "Station looked up", "Stop ID sent", "That stop is", "Tool", "Answer check"], rows)
    body += ("<p>Both calls count as tool matches, because a match depends only on the server and tool. BetaNYC’s answer check "
             "expects no outages at R32, and Gary’s call returned two at R20.</p>")
    body += (f"<p>{src('questions/council.json', 'City Council question 3')} asks “Who held District 33 at the start of 2015?” With "
             "only the Council server loaded, both models called its district lookup first. With all eight loaded, both began with "
             "the State Senate and Assembly, which number their districts too.</p>")
    body += table(["Assistant", "First reply asked", "After that"],
                  [[who("claude"), "State Senate, State Assembly and the City Council", "Nothing: the City Council call matched"],
                   [who("gary"), "State Senate and State Assembly", "The State Legislature twice more. Its calls failed without "
                    "that server’s API key"]])
    body += "<p>The question does not say which District 33, so asking would also have been a reasonable reply.</p>"

    body += '<h2>5. Right tool, wrong answer</h2>'
    body += ("<p>A match says only that the assistant picked an accepted tool. For each matched question we ran the matching call "
             "through BetaNYC’s own offline test runner for that server, with the assistant’s arguments in place of BetaNYC’s, and "
             f"applied BetaNYC’s answer check ({src('scripts/check-results.mjs', 'the check runner')}). The runners replay "
             "BetaNYC’s recorded data, so the checks need no keys and contact no live service.</p>")
    body += figure(3, "Matched questions by answer check", answers_chart(),
                   "Each bar is one run’s matched questions. Grey is a right answer under BetaNYC’s check and black a wrong one. "
                   f"Dashed is not checked. Across the four runs, {reasons['tool']} were not checked because BetaNYC has no check "
                   f"for the accepted tool used, {reasons['offline']} because BetaNYC’s own scripted call fails offline (mostly "
                   f"Council questions that need its full index), {reasons['rule']} because the check tests a server message "
                   f"instead of an answer, and {reasons['data']} because there is no recorded data for the assistant’s arguments.")
    rows = []
    for (sid, qid), runs in wrong_rows():
        title, did = WRONG[sid, qid]
        people = {}
        for model, servers in runs:
            people.setdefault(model, []).append(servers.lower())
        whom = "<br>".join(f"{MODEL[m].split()[0]}, {'both' if len(s) == 2 else s[0]}" for m, s in people.items())
        rows.append([f"<b>{names[sid]} {qid}</b><br><span class=\"q\">{esc(title)}</span>", whom, did])
    body += '<h3>The wrong answers</h3>'
    body += ('<p class="tn">“Both” means the assistant got it wrong with one server loaded and with all eight.</p>')
    body += table(["Question", "Assistant, servers", "What the matching call did"], rows, cls="wrong")
    body += ('<div class="box"><p><b>Checks we set aside.</b> Some of BetaNYC’s checks test how a server handles one exact call. '
             "Checkbook Q09, for example, checks that the server refuses a payroll search with no year, so an assistant that "
             "supplies a year can never pass it. We read every failing check and set ten aside. Each is listed with its reason in "
             f"{src('corrections.json', 'corrections.json')}. Paging arguments such as <code>limit</code> take BetaNYC’s values, "
             "since BetaNYC recorded data for its own page sizes.</p></div>")

    body += '<h2>6. Methods and limits</h2>'
    body += ("<h3>What the runs measure</h3><p>Each question ran with only its own server’s tools and again with all 134. Tool "
             "names carry a server prefix, so the assistant could tell the City Council’s <code>get_bill</code> from the State "
             "Legislature’s. The assistant saw each server’s instructions, tool descriptions and input schemas. When no tool in a "
             "reply matched and another reply remained, the runner executed the calls on the real servers and returned the results. "
             "On MTA Q03, “that weekend” had no date in the prompt. Gary asked which weekend, and the grader counted a miss.</p>")
    originals = {(sid, q["id"]): sid + "__" + q["expected"] for sid, s in catalog.items() for q in s["questions"]}
    before = [sum(bool(r["path"]) and r["path"][0]["tool"] == originals[r["server"], r["id"]] for r in rec["rows"])
              for rec in (claude, gary)]
    body += ("<h3>The labels we reviewed</h3><p>BetaNYC’s scripts are written to test the servers, so they sometimes pass a value "
             "the assistant would first have to look up. Charter Q01 asks which section sets up the Independent Budget Office, and "
             "the script passes § 259 to <code>get_section</code>. An assistant with only the question can use <code>search</code> "
             "to find it. We kept every question and its first scripted tool, accepted another tool on 16 questions and excluded "
             "Checkbook Q03, which tests how the server handles an invented parameter. We reviewed the labels after seeing the first "
             f"runs, so every change is listed with its evidence in {src('RESULTS.md#corrections', 'RESULTS.md')}.</p>")
    body += table(["First-call matches, one server loaded", "BetaNYC’s scripted tool only", "With the reviewed labels"],
                  [[who("claude"), before[0], C1[0]], [who("gary"), before[1], G1[0]]], numeric=(1, 2))
    body += ("<h3>What can vary</h3><p>We ran each setting once, on 13 December 2026, so differences of a few questions may not "
             "repeat. The registry has 27 questions and the MTA 12, so the registry counts for more than twice as much in totals. "
             "Claude ran through Anthropic’s API and Gary through an OpenAI-compatible endpoint on Gary AI’s server. The connection "
             "to that server dropped for 13 City Record questions in the all-server run, and we reran them with the same settings. "
             "We had no API keys for the State Legislation or Council servers, so setup calls there returned errors or, for the "
             "Council’s local search, nothing.</p>")
    body += (f'<p class="tn">Sources: {src("corrections.json", "question review")} · {src("src/prompt.mjs", "grader")} · '
             f'{src("src/episode.mjs", "turn logic")} · {src("scripts/publication.json", "run selection")} · '
             f'{src("result-checks.json", "answer checks")} · {link(REPO, "repository")}</p>')
    return page_html("Tool choice on BetaNYC’s MCP servers | Gary AI study", body)


# ---- printing ------------------------------------------------------------------------------------------------------
def chrome():
    for path in [os.environ.get("CHROME", ""), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                 "/Applications/Chromium.app/Contents/MacOS/Chromium", "google-chrome", "chromium"]:
        if path and (Path(path).exists() or shutil.which(path)):
            return path
    raise SystemExit("No Chrome found to print the PDF: set CHROME to its path.")


def print_pdf(html, pdf, tmp):
    page = Path(tmp) / (pdf.stem + ".html")
    page.write_text(html)
    run([chrome(), "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={pdf}", page.as_uri()],
        check=True, capture_output=True)


def github_figure(name, title, chart, tmp):
    """The chart alone on a page sized to fit it, rasterized for the README."""
    height = float(chart.split('viewBox="0 0 ')[1].split('"')[0].split()[1])
    width_in = 7.2
    height_in = height * width_in / W + 1.05
    html = (f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>'
            f'@page {{ size: {width_in + 0.6:.2f}in {height_in:.2f}in; margin: 0.3in; }}'
            f'html {{ font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #1c1c1c; -webkit-print-color-adjust: exact; }}'
            f'body {{ margin: 0; }} svg {{ display: block; }} .ft {{ font-size: 10pt; font-weight: 700; margin-bottom: 9pt; }}</style></head>'
            f'<body><div class="ft">{esc(title)}</div>{chart}</body></html>')
    pdf = Path(tmp) / f"{name}.pdf"
    print_pdf(html, pdf, tmp)
    run(["pdftoppm", "-png", "-singlefile", "-r", "200", str(pdf), str(OUT / "figures" / name)], check=True)


if __name__ == "__main__":
    for sub in ["pdf", "figures"]:
        (OUT / sub).mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory() as tmp:
        print_pdf(brief(), OUT / "pdf/tool-choice-brief.pdf", tmp)
        print_pdf(study(), OUT / "pdf/tool-choice-study.pdf", tmp)
        for name, title, chart in [("results", "When each run first called an accepted tool (121 questions)", stages_chart()),
                                   ("first-call-misses", "First-call misses by server, one server loaded", misses_chart()),
                                   ("answer-checks", "Matched questions by BetaNYC’s answer check", answers_chart())]:
            github_figure(name, title, chart, tmp)
    print("Wrote output/pdf and output/figures")
