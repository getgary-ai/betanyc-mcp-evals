"""Build the December 2026 brief, study and GitHub figures from the published paths.

Requires ReportLab and pdftoppm (Poppler). Run from any directory with Python 3.10+.
"""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from subprocess import check_output, run
from tempfile import TemporaryDirectory

from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output"
REPO = "https://github.com/getgary-ai/betanyc-mcp-evals"
SOURCE = f"{REPO}/blob/main/"
# The captions interpret specific recorded calls. Stop for editorial review if
# regrading, editing a log or changing the corpus would invalidate this edition.
raw = check_output(["node", "scripts/report.mjs", "--published", "--json"], cwd=ROOT)
if sha256(raw).hexdigest() != "4a2354c51c8abbff0a02e8dd8aca421177ef2e98dd36be5f2375a4cf27d608d4":
    raise ValueError("Publication inputs changed. Review the dated analysis before rebuilding.")
data = json.loads(raw)
catalog = {s["id"]: s for s in data["catalog"]}
claude, gary, claude_all, gary_all = data["runs"]
models = [(claude, "Claude Sonnet 5.5"), (gary, "Gary 2.1 Oak")]
names = dict(openleg="State legislation", registry="Data registry", council="City Council",
             nyc311="NYC 311", charter="Charter & laws", checkbook="Checkbook NYC",
             mta="MTA", record="City Record")


def stage(r):
    if r["result"] == "error":
        return None
    if r["first"] == "right":
        return 0
    return r["matchTurn"] or 4  # 1 = same reply, 2 or 3 = subsequent reply, 4 = miss


def index(record):
    return {(r["server"], r["id"]): stage(r) for r in record["rows"]}


def cumulative(record, subset=None):
    counts = Counter(v for k, v in index(record).items() if subset is None or k in subset)
    return [sum(counts[j] for j in range(i + 1)) for i in range(4)]


shared = set.intersection(*[{k for k, v in index(r).items() if v is not None} for r in data["runs"]])
MTA = "https://github.com/BetaNYC/mta-mcp/blob/7393dd8761eef621fe7cbb5ce39c88c3f282a012/eval/questions.json#L285-L309"
N = len(claude["rows"])
W, H = 612, 792
L, R = 44, W - 44
ink, muted, rule, paper = "#112842", "#475E71", "#CCD8DF", "#F2F6F8"
blue, rust, teal, gold, red = "#184FC1", "#B44118", "#007B70", "#AE6900", "#B63346"
white = "#FFFFFF"
sans, bold, serif, mono = "Vera", "VeraBold", "Times-Bold", "Courier-Bold"
pdfmetrics.registerFont(TTFont(sans, "Vera.ttf"))
pdfmetrics.registerFont(TTFont(bold, "VeraBd.ttf"))


def document(path, title, height=H):
    global c, h
    h = height
    c = Canvas(str(path), pagesize=(W, h), invariant=1, pageCompression=1, lang="en-US")
    c.setTitle(title)
    c.setAuthor("Gary AI")
    c.setSubject("Tool selection on BetaNYC MCP servers | 13 December 2026")
    c.setCreator("Gary AI / betanyc-mcp-evals")


def rect(x, y, w, height, color):
    c.setFillColor(HexColor(color))
    c.rect(x, h-y-height, w, height, stroke=0, fill=1)


def line(x, y, xx, yy, color=rule, size=.7):
    c.setLineWidth(size)
    c.setStrokeColor(HexColor(color))
    c.line(x, h-y, xx, h-yy)


def dot(x, y, radius, color):
    c.setFillColor(HexColor(color))
    c.circle(x, h-y, radius, stroke=0, fill=1)


def label(x, y, value, size=10, font=sans, color=ink, align="left", url=None):
    value = str(value)
    width = pdfmetrics.stringWidth(value, font, size)
    x -= {"left": 0, "right": width, "center": width/2}[align]
    if x < 2 or x+width > W-2 or y > h-2:
        raise ValueError(f"Label outside page at {x}, {y}: {value}")
    c.setFont(font, size)
    c.setFillColor(HexColor(color))
    c.drawString(x, h-y, value)
    if url:
        line(x, y+2, x+width, y+2, color, .45)
        c.linkURL(url, (x, h-y-3, x+width, h-y+size), relative=0)


def para(x, y, width, value, size=11, leading=16, color=ink, bottom=None):
    words = value.split()
    text = ""
    for word in words:
        trial = f"{text} {word}".strip()
        if pdfmetrics.stringWidth(trial, sans, size) > width:
            label(x, y, text, size, sans, color)
            y += leading
            text = word
        else:
            text = trial
    label(x, y, text, size, sans, color)
    if bottom and y > bottom:
        raise ValueError(f"Paragraph ends at {y}, past {bottom}: {value}")
    return y


def mark(x, y):
    # Two routes meet at a transfer station.
    for dy, color in [(-5, blue), (5, rust)]:
        line(x, y+dy, x+10, y+dy, color, 3.5)
        line(x+9, y+dy, x+23, y-dy, color, 3.5)
        line(x+22, y-dy, x+32, y-dy, color, 3.5)
    dot(x+16, y, 4.5, ink)
    dot(x+16, y, 2.5, white)


def page(section, title, num=0):
    rect(0, 0, W, h, white)
    mark(L, 37)
    label(L+42, 41, "GARY AI", 11, bold)
    label(L+108, 41, "CIVIC TECHNOLOGY     /     NEW YORK", 8, bold, muted)
    label(R, 41, "13 DEC 2026", 9, bold, muted, "right")
    line(L, 58, R, 58, ink, 1)
    label(L, 85, section.upper(), 9, bold, blue)
    label(L, 125, title, 31, serif)
    c.bookmarkPage(section)
    c.addOutlineEntry(title, section)
    line(L, 748, R, 748, ink)
    label(L, 767, "getgary-ai/betanyc-mcp-evals", 8.5, bold, blue, url=REPO)
    label(303, 767, "A Gary AI study  /  Not affiliated with BetaNYC", 8.5, sans, muted, "center")
    label(R, 767, f"STUDY     {num:02d} / 06" if num else "BRIEF     01 / 01", 8.5, bold, muted, "right")


def heading(y, text):
    label(L, y, text, 15, bold)


def source(x, y, title, path):
    label(x, y, title, 9, bold, blue, url=SOURCE+path)


def trajectory(y):
    """Cumulative matches. Separate the series labels even where counts coincide."""
    xs = [116, 249, 382, 515]
    for (record, name), x, color in zip(models, [L, 202], [blue, rust]):
        line(x, y, x+18, y, color, 2)
        dot(x+9, y, 4, color)
        if color == blue:
            dot(x+9, y, 1.9, white)
        label(x+25, y+3.5, name, 10, bold, color)
    label(R, y+3.5, "Cumulative matches out of 121", 9, sans, muted, "right")
    scale = lambda n: y+47+(120-n)*3.65
    for n in [90, 100, 110, 120]:
        yy = scale(n)
        line(76, yy, R, yy)
        label(65, yy+3, n, 9, sans, muted, "right")
    for x, name in zip(xs, ["First call", "End of reply 1", "End of reply 2", "End of reply 3"]):
        label(x, y+207, name, 10, bold, align="center")
    for (record, _), color in zip(models, [blue, rust]):
        counts = cumulative(record)
        for j in range(3):
            line(xs[j], scale(counts[j]), xs[j+1], scale(counts[j+1]), color, 2.4)
    for (record, _), color in zip(models, [blue, rust]):
        for j, (x, n) in enumerate(zip(xs, cumulative(record))):
            yy = scale(n)
            dot(x, yy, 5 if color == blue else 3.3, color)
            if color == blue:
                dot(x, yy, 2.3, white)
            above = (color == blue) == (j == 1)
            label(x, yy + (-10 if above else 19), n, 12, bold, color, "center")


def symbol(x, y, k):
    if k == 0:
        dot(x, y, 4, ink)
    elif k == 1:
        rect(x-3.7, y-3.7, 7.4, 7.4, teal)
    elif k in (2, 3):
        path = c.beginPath()
        path.moveTo(x, h-y+5)
        path.lineTo(x+4.8, h-y-3.7)
        path.lineTo(x-4.8, h-y-3.7)
        path.close()
        c.setFillColor(HexColor(gold))
        c.drawPath(path, stroke=0, fill=1)
    elif k == 4:
        for d in [-3.5, 3.5]:
            line(x-3.5, y-d, x+3.5, y+d, red, 2)
    else:
        line(x-3, y, x+3, y, muted, 1)


def matrix(y):
    for i, (x, title) in enumerate(zip([49, 146, 262, 382, 491],
                                      ["First call", "Rest of reply 1", "Reply 2 or 3", "Miss", "Excluded"])):
        symbol(x, y, [0, 1, 2, 4, None][i])
        label(x+10, y+3, title, 9, bold)
    label(L, y+31, "QUESTION ID", 8, bold, muted)
    for q in range(1, 28):
        label(158+q*13.2, y+31, f"{q:02}", 7.7, sans, muted, "center")
    label(R, y+31, "MATCHED", 8, bold, muted, "right")
    for i, sid in enumerate(catalog):
        yy = y+51+44*i
        line(L, yy-12, R, yy-12)
        label(L, yy+10, names[sid], 9.3, bold)
        for j, (record, short) in enumerate([(claude, "C"), (gary, "G")]):
            row = {int(q[1:]): k for (s, q), k in index(record).items() if s == sid}
            label(150, yy+16*j+3, short, 9, bold, muted, "center")
            for q in catalog[sid]["questions"]:
                num = int(q["id"][1:])
                symbol(158+num*13.2, yy+16*j, row.get(num))
            label(R, yy+16*j+3, f"{sum(k < 4 for k in row.values())}/{len(row)}", 9, bold, ink, "right")
    line(L, y+391, R, y+391)


def stations(y):
    """Follow both calls in the eight-server runs, including the ungraded stop ID."""
    for x, name in [(L, "ASSISTANT"), (191, "1   FIND STATION"), (355, "2   CHECK OUTAGES"), (523, "GRADE")]:
        label(x, y, name, 8.3, bold, muted, "left" if x == L else "center")
    for i, (run, title, color) in enumerate([(claude_all, "Claude", blue), (gary_all, "Gary", rust)]):
        row = next(r for r in run["rows"] if r["server"] == "mta" and r["id"] == "Q11")
        lookup, outage = row["path"]
        stop = outage["args"]["stop_id"]
        station = {"R32": "Union St", "R20": "14 St–Union Sq"}[stop]
        yy = y+31+i*56
        label(L, yy+4, title, 12, bold, color)
        line(112, yy, 480, yy, color, 2.6)
        for x in [191, 355]:
            dot(x, yy, 6, color)
            dot(x, yy, 3, white)
        dot(480, yy, 4, color)
        label(191, yy+20, '“'+lookup["args"]["query"]+'”', 10, bold, ink, "center")
        label(355, yy+20, f"{stop}   /   {station}", 10, bold, ink, "center")
        label(523, yy+4, "Match" if row["matchTurn"] else "Miss", 11, bold, teal, "center")


def brief():
    page("Research brief    /    BetaNYC MCP servers", "Tool choice on BetaNYC servers")
    para(L, 156, R-L, "BetaNYC’s eight MCP servers give AI assistants 134 tools for New York data. Its tests check what each tool returns. We asked 121 of its questions to Claude Sonnet 5.5 and Gary 2.1 Oak to see which tool each one called.", 11.5, 16.5, bottom=196)
    heading(227, "One server per question, up to three replies")
    trajectory(254)
    para(L, 486, R-L, "Gary led by 18 on the first call. By the end of that reply, Claude led by two: as the Charter server instructs, Claude called get_version first and a legal search alongside it. On BetaNYC’s original tools alone, first calls score 79 and 92.", 10.6, 15, bottom=527)
    line(L, 541, R, 541)
    label(L, 568, "All 134 tools in view", 17, serif)
    label(318, 568, "Union St or Union Square", 17, serif)
    para(L, 591, 245, "With all eight servers visible, Claude matched 114 of 121 questions and Gary matched 116 within three replies. Both matched 111 of the same questions and missed the same two registry questions.", 10.1, 14.5, bottom=672)
    para(318, 591, 250, "Asked about elevators at Union St (R), both called the outages tool, but Gary looked up Union Square. The grader counted both as matches. A check on the station ID would catch it.", 10.1, 14.5, bottom=672)
    rect(L, 685, R-L, 47, paper)
    label(55, 703, "Gary AI tested its own model and Claude, once per setting.", 9, bold)
    source(55, 721, "Scores and grading notes", "RESULTS.md")
    label(245, 721, "Union St test case", 9, bold, blue, url=MTA)
    c.showPage()


def bullets(y, items, size=10.3, leading=14.6):
    for body in items:
        dot(L+4, y-3.5, 2.4, ink)
        y = para(L+14, y, R-L-14, body, size, leading) + leading + 5
    return y


def summary():
    page("01    /    Summary", "Tool choice on BetaNYC servers", 1)
    y = 166
    heading(y, "Background")
    y = para(L, y+22, R-L, "BetaNYC, a New York civic-technology nonprofit, publishes eight Model Context Protocol (MCP) servers that let AI assistants look up City and State data, with 134 tools between them. BetaNYC’s tests check that each tool returns the right data for a scripted call. They don’t check whether an assistant that sees only the question calls that tool, and BetaNYC has asked for that kind of test.", 10.3, 14.6) + 27
    heading(y, "Method")
    y = para(L, y+22, R-L, "Gary AI asked 121 of BetaNYC’s test questions to Claude Sonnet 5.5 and to Gary 2.1 Oak, Gary AI’s own model, once with only the question’s server loaded and once with all eight. We scored the tool each assistant called. BetaNYC was not involved.", 10.3, 14.6) + 18
    cols = [262, 352, 442, R]
    for x, name in zip(cols, ["First call", "First reply", "By reply 3"]):
        label(x, y, name, 8.6, bold, muted, "right")
    y += 8
    for record, servers, name, color in [(claude, "One server", "Claude Sonnet 5.5", blue), (gary, "One server", "Gary 2.1 Oak", rust),
                                          (claude_all, "All eight", "Claude Sonnet 5.5", blue), (gary_all, "All eight", "Gary 2.1 Oak", rust)]:
        line(L, y, R, y)
        y += 15
        label(L, y, servers, 9.4, sans, muted)
        label(122, y, name, 9.6, bold, color)
        counts = cumulative(record)
        for x, n in zip(cols, [counts[0], counts[1], counts[3]]):
            label(x, y, n, 10, bold, ink, "right")
        y += 5
    line(L, y, R, y)
    y += 30
    heading(y, "Results")
    y = bullets(y+22, [
        "Within three replies, Claude matched 115 questions and Gary 120 with one server loaded, and 114 and 116 with all eight.",
        "Gary led by 18 on the first call, and Claude led by two by the end of that reply. The Charter server tells assistants to call get_version before answering legal questions, and Claude called it first.",
        "With all eight servers loaded, a question about City Council District 33 went to the State Legislature’s tools.",
        "For elevators at Union St (R), Gary looked up Union Square and still scored a match, because the grader ignores arguments.",
    ]) + 6
    heading(y, "Recommendations")
    para(L, y+22, R-L, "A next version of these tests could check the station or district ID along with the tool, and report first-reply scores beside first-call scores. Questions such as the District 33 one could name the jurisdiction.", 10.3, 14.6, bottom=738)
    c.showPage()


def overview():
    page("02    /    Tool choice on BetaNYC MCP servers", "First call and first reply", 2)
    para(L, 155, R-L, "In this comparison each of the 121 questions came with only its own server’s tools. One reply can request several tools, so a match can appear later in the same reply as the first call.", 12, 17, bottom=195)
    heading(214, "Questions matched at each step")
    trajectory(241)
    para(L, 469, R-L, "Figure 1. Each point counts questions where the model had called an accepted tool on the right server. The first two points are the same reply: the first counts only its first call, the second any call in it.", 9.2, 13, muted, bottom=502)
    heading(532, "When the first match appeared")
    xs = [242, 327, 397, 466, 546]
    for x, name in zip(xs, ["First call", "Rest of reply 1", "Reply 2", "Reply 3", "Miss"]):
        label(x, 560, name, 9, bold, muted, "right")
    for i, (record, name) in enumerate(models):
        yy = 586+i*27
        line(L, yy-17, R, yy-17)
        label(L, yy, name, 10, bold, [blue, rust][i])
        counts = Counter(index(record).values())
        for j, x in enumerate(xs):
            label(x, yy, counts[j], 11, bold, ink, "right")
    line(L, 624, R, 624)
    para(L, 646, R-L, "Claude included an accepted tool in the same reply on 22 of its 33 first-call misses. Gary did so on two of 15 and added another 12 matches on later turns. Each model saw the server’s instructions, tool descriptions and input schemas. Page 5 compares the full catalog.", 10.6, 15, bottom=702)
    source(L, 725, "Claude run log", "runs/"+claude["file"])
    source(162, 725, "Gary run log", "runs/"+gary["file"])
    label(R, 725, "Tool selection only  /  No answer grading", 9, sans, muted, "right")
    c.showPage()


def by_server():
    page("03    /    Server breakdown", "The Charter explains most of the gap", 3)
    para(L, 154, R-L, "On the first call, Gary matched 16 of 17 Charter questions and Claude matched one. By the end of the first reply, both had matched 16.", 11.3, 16, bottom=187)
    matrix(217)
    para(L, 630, R-L, "Figure 2. Each column follows the original question number within a server. C is Claude Sonnet 5.5 and G is Gary 2.1 Oak. The right column counts matches by the end of reply 3. Checkbook Q03 is excluded.", 9.3, 13, muted, bottom=659)
    para(L, 686, R-L, "The Charter server’s instructions tell assistants to call get_version before answering legal questions. On 15 questions Claude did, and requested an accepted tool in the same reply. The first-call score counts those as misses.", 10.4, 15, bottom=730)
    c.showPage()


def examples():
    page("04    /    Reading a call sequence", "Two call sequences", 4)
    para(L, 154, R-L, "Both examples use all eight servers. When no tool in a reply matches and another reply remains, the runner executes the calls and returns their results.", 11, 16, bottom=192)
    label(L, 212, "MTA    /    Q11", 9, bold, blue, url=MTA)
    label(L, 241, "“Are the elevators at Union St (R) out?”", 20, serif)
    stations(267)
    para(L, 403, R-L, "Figure 3. Both models called resolve_station and then get_accessibility_outages. BetaNYC’s test specifies R32. Gary sent R20, the stop for 14 St–Union Sq. The grader accepts either call because it ignores arguments.", 9.6, 13.5, muted, bottom=447)
    line(L, 463, R, 463)
    label(L, 488, "CITY COUNCIL    /    Q03", 9, bold, blue)
    label(L, 516, "“Who held District 33 at the start of 2015?”", 19, serif)
    rect(L, 535, R-L, 67, paper)
    for i, (name, color, last) in enumerate([("Claude", blue, "City Council"), ("Gary", rust, "No Council call")]):
        y = 558+27*i
        label(56, y, name, 10, bold, color)
        label(136, y, "State Senate", 10, bold)
        label(228, y, "+", 11, bold, muted)
        label(252, y, "State Assembly", 10, bold)
        if not i:
            label(374, y, "+", 11, bold, muted)
        label(405, y, last, 10, bold, muted if i else teal)
    para(L, 625, R-L, "Figure 4. First reply only. Both started with state districts. Claude also requested the City Council member in that reply. Gary stayed with the state server for all three replies, where its calls failed: we ran without that server’s API key.", 9.6, 13.5, muted, bottom=661)
    para(L, 688, R-L, "The question doesn’t say which District 33. State districts share the number, so a clarifying question would also be a reasonable reply.", 10.6, 15, bottom=730)
    c.showPage()


def comparison(y):
    """Use the identical set of question IDs in both conditions for both models."""
    label(L, y, "MATCHES BY REPLY 3", 8.5, bold, muted)
    label(R, y, f"{len(shared)} questions per row, matches first", 9, bold, muted, "right")
    for i, (name, a, b, color) in enumerate([("Claude Sonnet 5.5", claude, claude_all, blue),
                                             ("Gary 2.1 Oak", gary, gary_all, rust)]):
        yy = y+35+i*95
        line(L, yy-21, R, yy-21)
        label(L, yy, name, 10.5, bold, color)
        for j, (run, desc) in enumerate([(a, "One server"), (b, "All eight")]):
            count = cumulative(run, shared)[-1]
            Y = yy+22+j*24
            label(L, Y+3, desc, 9.5, sans)
            for k in range(len(shared)):
                rect(134+371*k/len(shared), Y-6, 371/len(shared)-.62, 12, color if k < count else rule)
            label(R, Y+3, f"{count}/{len(shared)}", 9.6, bold, ink, "right")
    line(L, y+204, R, y+204)


def scope():
    page("05    /    Catalog size", "One server or all eight", 5)
    para(L, 154, R-L, "We asked the same 121 questions with all 134 tools available. Each tool name carried a server prefix, so the assistant could distinguish the City Council’s get_bill from the State Legislature’s get_bill.", 11, 16, bottom=193)
    comparison(230)
    para(L, 455, R-L, "Figure 5. Each block is one question. Gray marks the misses. Blocks are sorted, so they do not line up by question. With all tools visible, both models matched 111 questions in common. Three matched only for Claude, five only for Gary and two for neither.", 9.4, 13.5, muted, bottom=496)
    heading(532, "Questions that changed outcome")
    para(L, 558, R-L, "Claude matched four questions only with one server and three only with all eight. Gary matched five only with one server and one only with all eight. A single run in each setting cannot establish that catalog size caused the differences.", 10.6, 15, bottom=604)
    rect(L, 620, R-L, 73, paper)
    label(56, 641, "Two registry questions both models missed", 10.3, bold)
    para(56, 661, R-L-24, "Q11 and Q27 expected how_to_query. Claude replied directly. Gary tried the Council server for legislation and the 311 server for request status.", 9.8, 14, bottom=685)
    source(L, 724, "Claude, all servers", "runs/"+claude_all["file"])
    source(201, 724, "Gary, all servers", "runs/"+gary_all["file"])
    source(364, 724, "Full score table", "RESULTS.md")
    c.showPage()


def methods():
    page("06    /    Methods and limitations", "How we scored", 6)
    para(L, 154, R-L, "BetaNYC’s tests supply scripted calls. We kept their first tool for every scored question, accepted an additional tool on 16 and excluded one test of how a server handles a bad parameter.", 11, 16, bottom=193)
    heading(223, "How the reviewed labels affect first-call scores")
    for x, name, col in [(L+5, "Scripted tool only", muted), (222, "Reviewed labels", teal)]:
        dot(x, 249, 4, col)
        label(x+11, 252, name, 9.4, bold, col)
    label(R, 252, "Matches out of 121", 9, sans, muted, "right")
    scale = lambda n: 209+(n-75)*9.4
    for n in [75, 85, 95, 105]:
        x = scale(n)
        line(x, 271, x, 368)
        label(x, 384, n, 8.6, sans, muted, "center")
    originals = {(sid, q["id"]): sid+"__"+q["expected"]
                 for sid, s in catalog.items() for q in s["questions"]}
    for i, (record, name) in enumerate(models):
        before = sum(bool(r["path"]) and r["path"][0]["tool"] == originals[r["server"], r["id"]]
                     for r in record["rows"])
        after = cumulative(record)[0]
        y = 296+48*i
        label(L, y+3, name, 10, bold)
        line(scale(before), y, scale(after), y, teal, 2)
        for n, col, dx, align in [(before, muted, -9, "right"), (after, teal, 9, "left")]:
            dot(scale(n), y, 5, col)
            rect(scale(n)+dx-(23 if dx < 0 else 0), y-9, 23, 18, white)
            label(scale(n)+dx, y+4, n, 11, bold, col, align)
    para(L, 409, R-L, "Figure 6. One server per question, two grading rules. The review adds nine matches for Claude and 14 for Gary. Charter Q01 allows search because the script supplies the section number. The axis starts at 75.", 9.3, 13, muted, bottom=446)
    line(L, 458, R, 458)
    for x, title, body in [
        (L, "What the runs measure", "We scored the server prefix and tool name. Arguments, returned data and final answers were outside scope. On MTA Q03, “that weekend” had no date in the prompt. Gary asked which weekend the user meant, and the grader counted a miss."),
        (316, "What can vary", "The registry has 27 questions and the MTA 12, so the registry counts twice as much in totals. We ran each setting once. The connection to Gary’s server dropped for 13 City Record questions, and we reran them.")]:
        label(x, 486, title, 17, serif)
        para(x, 509, 250, body, 10.2, 14.5, bottom=608)
    rect(L, 621, R-L, 108, paper)
    label(56, 642, "Data and reproducibility", 11, bold)
    para(56, 662, 496, "Claude ran through Anthropic’s API and Gary through an OpenAI-compatible endpoint. We reviewed labels after seeing early misses, and every change is in the question review. We had no keys for the State Legislation or Council servers, so setup calls there returned errors.", 9.7, 13.5, bottom=697)
    for x, title, path in [(56, "Question review", "corrections.json"), (182, "Grading code", "src/prompt.mjs"),
                           (295, "Turn logic", "src/episode.mjs"), (394, "Run selection", "scripts/publication.json")]:
        source(x, 717, title, path)
    c.showPage()


def github_figure(key, title, height, draw, note):
    # Use the same vector artwork as the print edition. A solid background
    # keeps the palette legible with both light and dark GitHub themes.
    with TemporaryDirectory() as tmp:
        pdf = Path(tmp)/"art.pdf"
        document(pdf, title, height)
        rect(0, 0, W, h, white)
        rect(0, 0, W, 66, ink)
        label(L, 24, "GARY AI     /     BETANYC MCP EVALUATION", 8.6, bold, "#BFD7F8")
        label(R, 24, "13 DEC 2026", 8.6, bold, "#BFD7F8", "right")
        label(L, 51, title, 20, bold, white)
        draw(97)
        label(L, h-18, note, 9.5, sans, muted)
        c.showPage()
        c.save()
        run(["pdftoppm", "-png", "-singlefile", "-r", "216", str(pdf), str(OUT/"figures"/key)], check=True)


if __name__ == "__main__":
    for subdir in ["pdf", "figures"]:
        (OUT/subdir).mkdir(exist_ok=True, parents=True)
    document(OUT/"pdf/tool-choice-brief.pdf", "Tool choice on BetaNYC MCP servers | Gary AI research brief")
    brief()
    c.save()
    document(OUT/"pdf/tool-choice-study.pdf", "Tool choice on BetaNYC MCP servers | Gary AI study")
    for render in [summary, overview, by_server, examples, scope, methods]:
        render()
    c.save()
    github_figure("stations", "Same outage tool, different stations", 262, stations,
                  "MTA Q11   /   All eight servers visible. The grader accepts both calls. Only R32 is Union St.")
    github_figure("matches", "When did each assistant find the tool?", 345, trajectory,
                  "One server per question. One reply can request several tools. Only the tool choice is scored.")
    github_figure("catalog", "One server or all 134 tools?", 347, comparison,
                  "Each block is one question. Gray marks a miss. Blocks are sorted, not aligned by question.")
    github_figure("questions", "Every question, one server at a time", 534, matrix,
                  "C = Claude Sonnet 5.5    /    G = Gary 2.1 Oak    /    Matched = by the end of reply 3.")
