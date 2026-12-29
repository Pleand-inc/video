#!/usr/bin/env python3
"""Keep the records of the videos: what Claude handed over, what a person made of it, and which corrections come back.

usage: record.py handoff <project> <category> <sequence> [--again] [--trial "<text>"]
                                                                     save the first cut as it is now, before a person edits it
       record.py finish <video> <project> <sequence>                 compare the final cut with it and write the result into the record
       record.py results <video> <key>=<value> ...                   add what the video earned after it went out, such as views=12000 days=7
       record.py pending                                             videos handed over and not yet recorded as finished
       record.py points [<category>]                                 corrections that no retrospective has settled, most frequent first
       record.py trials [<category>]                                 what each video tried and what it earned
       record.py retrospective                                       start the file of a retrospective from the finished records

--trial is the one thing this video tries that the team has not proven, in a sentence. With --again the old one stays unless a new one is given.

Every command takes --records <folder>; the usual one is experience/ of the repository.
A category is the name of a file in knowledge/styles, such as recipe or meta-ad.
"""
import datetime, json, os, re, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cut import Reader, compare, nfc, say  # noqa: E402

PLUGIN = os.path.dirname(os.path.dirname(HERE))
OFTEN = 3      # videos. Two can be chance or one shoot. A first guess, to be judged at the first retrospective
CATEGORIES = sorted(n[:-3] for n in os.listdir(os.path.join(PLUGIN, "knowledge", "styles")) if n.endswith(".md") and n != "common.md")
KINDS = ("fault", "taste", "result")   # a fault is wrong in any video, a taste is a person's choice, a result is backed by what a video earned
POINT = re.compile(r"^- `([a-z0-9-]+)`(?: \((%s)\))?: (.+)$" % "|".join(KINDS), re.M)
SETTLED = re.compile(r"^- `([a-z0-9-]+)` -> (added|changed|removed|left)\b", re.M)
today = lambda: datetime.date.today().isoformat()


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".new", "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(path + ".new", path)


def records(root):
    """name -> (fields, text) of every video."""
    folder, out = os.path.join(root, "videos"), {}
    for n in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if n.endswith(".md"):
            text = read(os.path.join(folder, n))
            head = re.match(r"---\n(.*?)\n---\n", text, re.S)
            if not head:
                sys.exit(f"{n} has no fields between --- lines at the top")
            out[nfc(n[:-3])] = dict(line.split(": ", 1) for line in head[1].split("\n") if ": " in line), text
    return out


def fields(text, **new):
    """The record with some of its fields set."""
    for key, value in new.items():
        text, n = re.subn(rf"^{key}:.*$", lambda _: f"{key}: {value}", text, count=1, flags=re.M)
        if not n:
            sys.exit(f"the record has no field {key}")
    return text


def section(text, title):
    found = re.search(rf"^# {title}\n(.*?)(?=^# |\Z)", text, re.S | re.M)
    return found[1].strip() if found else ""


def handoff(root, project, category, sequence, again=False, trial=None):
    if category not in CATEGORIES:
        sys.exit(f"no category {category}. There are: {', '.join(CATEGORIES)}")
    reader, sequence = Reader(project), nfc(sequence)
    if sequence not in reader.sequences:
        sys.exit(f"no sequence {sequence} in the project. It has: {', '.join(reader.sequences)}")
    cut = reader.cut(sequence)
    if not cut["pictures"]:
        sys.exit(f"{sequence} is empty")
    job = nfc(os.path.basename(os.path.dirname(os.path.dirname(os.path.abspath(project)))))
    day = re.match(r"\d{2,4}\.\d{1,2}\.\d{1,2}", job)
    title = re.sub(r"_\d+$", "", re.sub(r"^\d{2}\.\s*", "", sequence))
    name = f"{day[0]}_{title}" if day else title
    path, file = os.path.join(os.path.dirname(os.path.abspath(project)), "handoff.json"), os.path.join(root, "videos", name + ".md")
    saved = json.loads(read(path)) if os.path.exists(path) else {}
    if (sequence in saved or os.path.exists(file)) and not again:
        sys.exit(f"{name} was handed over before. Use --again only when no person has edited the cut since, for it replaces what they are compared with")
    if os.path.exists(file) and "\nstate: handed-over\n" not in read(file):
        sys.exit(f"{name} is finished. Its record stays as it is")
    if trial is None and os.path.exists(file):
        trial = section(read(file), "Trial")
    saved[sequence] = dict(date=today(), category=category, cut=cut)
    write(path, json.dumps(saved, ensure_ascii=False, indent=1))
    write(file, f"---\nvideo: {name}\njob: {job}\ncategory: {category}\nstate: handed-over\nfirst_cut: {sequence}\nhanded_over: {today()}\nfinal_cut: \nfinished: \nkept: \n---\n\n"
                f"# Trial\n\n{(trial or '').strip()}\n\n# What changed\n\n# Why\n\n# Points\n\n# Results\n")
    print(f"handed over: {name}, {cut['seconds']:.1f} s, {len(cut['pictures'])} cuts, {len(cut['captions'])} captions\n{path}\n{file}")


def find_handoff(root, name, project, first):
    """handoff.json lies beside the project. When the editor worked elsewhere, it is still in the job on this Mac."""
    places = [os.path.dirname(os.path.abspath(project))]
    places += [os.path.join(os.path.dirname(os.path.abspath(root)), "jobs", records(root)[name][0]["job"], "2.프로젝트")]
    for place in places:
        path = os.path.join(place, "handoff.json")
        if os.path.exists(path) and first in (saved := json.loads(read(path))):
            return saved[first]["cut"]
    sys.exit(f"no handoff.json with {first} in: {', '.join(places)}")


def finish(root, name, project, sequence):
    name, all_records = nfc(name), records(root)
    if name not in all_records:
        sys.exit(f"no record {name}. There are: {', '.join(all_records) or 'none'}")
    head, text = all_records[name]
    if head["state"] != "handed-over":
        sys.exit(f"{name} is finished already")
    first, reader = find_handoff(root, name, project, head["first_cut"]), Reader(project)
    if nfc(sequence) not in reader.sequences:
        sys.exit(f"no sequence {sequence} in the project. It has: {', '.join(reader.sequences)}")
    difference = compare(first, reader.cut(sequence))
    lines = "\n".join(("  " if line.startswith("  ") else "") + "- " + line.strip() for line in say(difference).split("\n"))
    text = fields(text, state="finished", final_cut=nfc(sequence), finished=today(), kept=f"{difference['kept']:.2f}")
    text = re.sub(r"# What changed\n.*?(?=\n# Why)", lambda _: "# What changed\n\n" + lines + "\n", text, count=1, flags=re.S)
    write(os.path.join(root, "videos", name + ".md"), text)
    print(say(difference))


def results(root, name, pairs):
    name, all_records = nfc(name), records(root)
    if name not in all_records:
        sys.exit(f"no record {name}. There are: {', '.join(all_records) or 'none'}")
    if not pairs or any(not re.match(r"[a-z0-9_]+=.+$", p, re.S) for p in pairs):
        sys.exit("give the results as key=value, such as views=12000 hold_3s=0.42 days=7")
    lines, line = all_records[name][1].rstrip("\n").split("\n"), f"- {today()}: " + ", ".join(nfc(p) for p in pairs)
    if "# Results" not in lines:
        lines += ["", "# Results"]
    at = lines.index("# Results") + 1
    end = next((i for i in range(at, len(lines)) if lines[i].startswith("# ")), len(lines))   # the section ends at the next title
    earlier = [l for l in lines[at:end] if l.strip()]
    text = "\n".join(lines[:at] + [""] + earlier + [line] + ([""] + lines[end:] if end < len(lines) else [])) + "\n"
    write(os.path.join(root, "videos", name + ".md"), text)
    print(f"{name}\n{line}")


def trials(root, category=None):
    if category and category not in CATEGORIES:
        sys.exit(f"no category {category}. There are: {', '.join(CATEGORIES)}")
    lines = {}
    for name, (head, text) in records(root).items():
        if category in (None, head["category"]):
            earned = [l[2:] for l in section(text, "Results").split("\n") if l.startswith("- ")]
            lines[name] = (f"- {name} ({head['category']}, {head['state']}{', kept ' + head['kept'] if head['kept'].strip() else ''})\n"
                           f"  - tried: {section(text, 'Trial') or 'nothing named'}\n" + "\n".join(f"  - earned {e}" for e in earned or ["nothing yet"]))
    return lines


def pending(root):
    for name, (head, _) in records(root).items():
        if head["state"] == "handed-over":
            print(f"{name}: {head['category']}, handed over on {head['handed_over']}, job {head['job']}")


def open_points(root):
    """point -> category -> [(video, text)], without the videos that settled it."""
    folder, settled = os.path.join(root, "retrospectives"), defaultdict(set)
    for n in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        text = read(os.path.join(folder, n))
        videos = set(re.findall(r"^- read: (.+)$", text, re.M))
        for point, _ in SETTLED.findall(text):
            settled[point] |= videos
    out = defaultdict(lambda: defaultdict(list))
    for name, (head, text) in records(root).items():
        if head["state"] == "finished":
            for point, (kind, words) in {p: (k, w) for p, k, w in POINT.findall(text)}.items():
                if name not in settled[point]:
                    out[point][head["category"]].append((name, kind or "unsorted", words))
    return out


def points(root, category=None):
    if category and category not in CATEGORIES:
        sys.exit(f"no category {category}. There are: {', '.join(CATEGORIES)}")
    lines = []
    for point, by in open_points(root).items():
        count, most = sum(map(len, by.values())), max(by, key=lambda c: len(by[c]))
        if category and category not in by:
            continue
        where = f"often in {most}" if len(by[most]) >= OFTEN else "often, across categories" if count >= OFTEN else "seen"
        kinds = sorted({kind for v in by.values() for _, kind, _ in v})
        lines.append((-count, f"- `{point}`: {where}, {count} videos ({', '.join(f'{c} {len(v)}' for c, v in sorted(by.items()))}), {' and '.join(kinds)}\n"
                      + "\n".join(f"  - {name}: {words}" for v in by.values() for name, _, words in v)))
    return "\n".join(text for _, text in sorted(lines))


def retrospective(root):
    done = {k: h for k, (h, _) in records(root).items() if h["state"] == "finished"}
    if not done:
        sys.exit("no finished record yet, so there is nothing to look back on")
    path = os.path.join(root, "retrospectives", today() + ".md")
    if os.path.exists(path):
        sys.exit(f"{path} exists already")
    kept = defaultdict(list)
    for head in sorted(done.values(), key=lambda h: h["finished"]):
        kept[head["category"]].append(head["kept"])
    write(path, f"# Retrospective of {today()}\n\n## Records\n\n" + "\n".join(f"- read: {n}" for n in done)
          + "\n\n## Kept of the first cut, oldest first\n\n" + "\n".join(f"- {c}: {', '.join(v)}" for c, v in sorted(kept.items()))
          + "\n\n## Trials and what they earned\n\n" + "\n".join(block for name, block in trials(root).items() if name in done)
          + "\n\n## Open points\n\n" + (points(root) or "none") + "\n\n## Decisions of the user\n\n")
    print(read(path) + path)


def main():
    args, root = sys.argv[1:], os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(PLUGIN))), "experience")
    if "--records" in args[:-1]:
        at = args.index("--records")
        root = args[at + 1]
        del args[at:at + 2]
    trial = None
    if "--trial" in args[:-1]:
        at = args.index("--trial")
        trial = args[at + 1]
        del args[at:at + 2]
    again = "--again" in args
    args = [a for a in args if a != "--again"]
    command, rest = (args or [""])[0], args[1:]
    if command == "handoff" and len(rest) == 3:
        handoff(root, *rest, again=again, trial=trial)
    elif command == "finish" and len(rest) == 3:
        finish(root, *rest)
    elif command == "results" and len(rest) > 1:
        results(root, rest[0], rest[1:])
    elif command == "trials" and len(rest) < 2:
        print("\n".join(trials(root, *rest).values()) or "no records")
    elif command == "pending" and not rest:
        pending(root)
    elif command == "points" and len(rest) < 2:
        print(points(root, *rest) or "no open points")
    elif command == "retrospective" and not rest:
        retrospective(root)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
