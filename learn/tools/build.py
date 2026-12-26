#!/usr/bin/env python3
"""Build learn/data/*.json from learn/lessons/*.txt and the transcripts in subs/.

Usage (from the repo root):  python3 learn/tools/build.py      needs: openpyxl

It also finds every line in every transcript where a taught phrase appears, so the
site can show the "Gặp lại" (seen again) reminders. Re-run it after adding a
transcript or a lesson. The lesson format is described in learn/README.md.
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
LEARN = ROOT / "learn"
PREFIX = "Language Reactor - "
errors = []


def secs(t):
    t = str(t).strip()
    if t.endswith("s"):
        return int(float(t[:-1]))
    total = 0
    for part in t.split(":"):
        total = total * 60 + int(part)
    return total


def cells(s, n, where):
    out = [c.strip() for c in s.split(" | ")]
    if len(out) != n:
        errors.append(f"{where}: expected {n} parts, got {len(out)}: {s[:70]}")
        out += [""] * n
    return out[:n]


def alts(s):
    return [a.strip() for a in s.split(" / ")]


def parse(path):
    meta, sessions, phrase = {}, [], None
    for no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line, where = raw.strip(), f"{path.name}:{no}"
        if not line:
            continue
        tag, _, body = line.partition(" ")
        if tag.startswith("@"):
            meta[tag[1:]] = body
        elif tag == "==":
            title, a, b = cells(body, 3, where)
            sessions.append(dict(title=title, **{"from": secs(a), "to": secs(b)},
                                 phrases=[], choose=[], talk=[], write=None))
        elif tag == "#":
            pid, en, vi, lv, t = cells(body, 5, where)
            phrase = dict(id=pid, en=en, vi=vi, lv=lv, t=secs(t), x=[])
            sessions[-1]["phrases"].append(phrase)
        elif tag == "L":
            phrase["line"] = cells(body, 2, where)
        elif tag == "H":
            phrase["head"] = body
            if re.sub(r"[{}]", "", body) not in re.sub(r"[{}]", "", phrase["line"][0]) or "{" not in body:
                errors.append(f"{where}: H must be a part of the line, with the {{phrase}} marked: {body}")
        elif tag in "SUTP":
            phrase[{"S": "scene", "U": "use", "T": "tip", "P": "re"}[tag]] = body
        elif tag == "X":
            phrase["x"].append(cells(body, 3, where))
        elif tag == "G":
            phrase["g"] = cells(body, 2, where)
        elif tag == "R":
            vi, ans = cells(body, 2, where)
            phrase["r"] = [vi, alts(ans)]
        elif tag == "C":
            q, opts, why = cells(body, 3, where)
            opts = [o.strip() for o in opts.split(" ; ")]
            right = [o for o in opts if o.endswith("*")]
            if len(right) != 1 or "___" not in q:
                errors.append(f"{where}: needs ___ and exactly one option marked *")
            sessions[-1]["choose"].append(
                dict(q=q, a=right[0][:-1] if right else "", opts=[o.rstrip("*") for o in opts], why=why))
        elif tag == "D":
            sessions[-1]["talk"].append(cells(body, 2, where))
        elif tag == "W":
            sessions[-1]["write"] = cells(body, 2, where)
        else:
            errors.append(f"{where}: unknown line type {tag!r}")
    for k in ("season", "episode", "part"):
        meta[k] = int(meta[k])
    if "special" in meta:
        meta["special"] = meta["special"] == "yes"
    if "scenes" in meta:
        meta["scenes"] = [n.strip() for n in meta["scenes"].split(" ; ")]
    meta["id"] = path.stem
    meta["from"], meta["to"] = secs(meta["from"]), secs(meta["to"])
    meta["sessions"] = sessions
    # @days 3 2 = Day 1 has the first 3 groups, Day 2 the next 2 (with @scenes: the same, for each scene)
    meta["days"] = [int(n) for n in meta.get("days", "").split()]
    if sum(meta["days"]) != len(sessions):
        errors.append(f"{path.name}: @days must add up to {len(sessions)} groups")
    if len(meta.get("scenes", meta["days"])) != len(meta["days"]):
        errors.append(f"{path.name}: @scenes needs one name for each number in @days")
    return meta


def transcript(path):
    ws = openpyxl.load_workbook(path, read_only=True)["Subtitles"]
    rows = []
    for row in ws.iter_rows(min_row=2, max_col=3, values_only=True):
        t, en, vi = (*row, None, None)[:3]           # some exports have no translation column
        if en and "♪" not in str(en):
            rows.append((secs(t), re.sub(r"\s+", " ", str(en)).strip(), re.sub(r"\s+", " ", str(vi or "")).strip()))
    return rows


NAMES = """Ross Rachel Monica Chandler Joey Phoebe Carol Carl Barry Paul Janice Angela Bob Rach Pheebs
Aruba Florida Frannie Joan David Pinocchio Mon Mindy Susan Julia Minnie Helen Geller Willick Marsha Martha Ludwin Ludwins
Oberman Robbie Enterprise Daddy English American Mr. Mrs. Monday Tuesday Wednesday Thursday Friday Saturday Sunday I God""".split()


# Lines we do not show to students as reminders (the search site still has them)
SKIP = re.compile(r"\b(naked|sex|sexually|turned on|horny|virgin\w*|orgasms?|spit on|sle(ep|pt) with|fucking|bitch|(my|your) ass)\b", re.I)


def natural(s):
    """Subtitles are often ALL CAPS; make them readable. Mixed-case lines are kept."""
    if s != s.upper():                           # "-Hi. -BECKY: (SIGHS) Hey." -> "Hi. Hey."
        s = re.sub(r"\([A-Z][^)a-z]*\)", " ", s)
        s = re.sub(r"(^|\s)-(?=\S)", " ", s)
        s = re.sub(r"(^|(?<=\s))[A-Z][A-Z' ]+\d*: ?", "", s)
        s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"^[A-Z][a-z]+: ", "", s)          # speaker's name
    if s != s.upper():
        s = re.sub(r" [A-Z][a-z]+: .*", "", s)   # a second speaker's name, then their line
    if s != s.upper():
        return s
    s = s.lower()
    s = re.sub(r"(^|(?<!\.\.)[.?!:]\s+|^[\"'( .]+|[.?!]\s*\"\s*)([a-z])", lambda m: m[1] + m[2].upper(), s)
    for n in NAMES:
        s = re.sub(rf"\b{re.escape(n.lower())}(?!\w)", n, s)
    return s


def main():
    lessons = [parse(p) for p in sorted((LEARN / "lessons").glob("*.txt"))]
    notes = json.loads((ROOT / "notes.json").read_text(encoding="utf-8"))
    names = notes.get("_shows", {})
    subs = {p.stem.removeprefix(PREFIX): transcript(p) for p in sorted((ROOT / "subs").glob("*.xlsx"))}

    def episode(key):
        n = notes.get(key)
        if n:
            return n["show"], n.get("season") or 0, n.get("episode") or 0
        m = re.match(r"(.*?) T(\d+)\b", key)
        return (names.get(m[1], m[1]), 1, int(m[2])) if m else (key, 0, 0)

    seen, ids = {}, set()
    for les in lessons:
        rows = subs.get(les["file"])
        if rows is None:
            errors.append(f"{les['id']}: no transcript named {les['file']!r}")
            rows = []
        for ses in les["sessions"]:
            for p in ses["phrases"]:
                who = f"{les['id']}#{p['id']}"
                if p["id"] in ids:
                    errors.append(f"{who}: phrase id already used")
                ids.add(p["id"])
                missing = {"line", "scene", "use", "tip", "g", "r", "re"} - p.keys()
                if missing or len(p["x"]) != 4:
                    errors.append(f"{who}: missing {missing or 'examples (needs 4)'}")
                    continue
                for s in [p["line"][0], p["g"][0], *(x[1] for x in p["x"])]:
                    if not re.search(r"\{[^{}]+\}", s):
                        errors.append(f"{who}: no {{phrase}} marked in: {s}")
                if not ses["from"] <= p["t"] <= ses["to"]:
                    errors.append(f"{who}: time is outside its session")
                rx = re.compile(p.pop("re"), re.I)
                hits = []
                for key, lines in subs.items():
                    show, season, ep = episode(key)
                    hits += [dict(show=show, season=season, episode=ep, t=t, en=natural(en), vi=vi)
                             for t, en, vi in lines if rx.search(en)]
                hits.sort(key=lambda h: (h["show"], h["season"], h["episode"], h["t"]))
                own = [h for h in hits if (h["show"], h["season"], h["episode"]) == (les["show"], les["season"], les["episode"])]
                if not any(abs(h["t"] - p["t"]) <= 3 for h in own):
                    errors.append(f"{who}: pattern does not match the transcript near its own time")
                seen[p["id"]] = [h for h in hits if not SKIP.search(h["en"])]
                # "Chọn cụm hợp cảnh" câu nào hỏi cụm này thì ghi id, để câu trả lời sai vào danh sách cần ôn
                for c in ses["choose"]:
                    at = c["q"].index("___")
                    if any(m.start() < at + len(c["a"]) and m.end() > at for m in rx.finditer(c["q"].replace("___", c["a"]))):
                        c["id"] = p["id"]
    if errors:
        sys.exit("\n".join(errors))

    data = LEARN / "data"
    data.mkdir(exist_ok=True)
    lessons.sort(key=lambda x: (x["show"], x["season"], x["episode"], x["part"]))
    (data / "lessons.json").write_text(json.dumps(lessons, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (data / "seen.json").write_text(json.dumps(seen, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for les in lessons:
        print(les["id"], [len(s["phrases"]) for s in les["sessions"]], "phrases per session")


if __name__ == "__main__":
    main()
