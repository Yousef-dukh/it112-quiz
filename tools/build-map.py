import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
boundaries = [
    (1, "Computer Fundamentals", 1, 26, ""),
    (2, "Numbering System", 27, 87, ""),
    (3, "Computer Components", 88, 157, "2-4 7 13-24 34-36 45-46 57 59-64"),
    (4, "Memory, Storage, and File Systems", 158, 211, "4-5 8-13 28-35 40-42"),
    (5, "Operating Systems, Software, and the Internet", 212, 355, "6-9 16-28 34-37 41-50 54-86 93 106-111 131 134-138"),
    (6, "Introduction to Networking", 356, 450, "16-20 22-27 29-34 47 63-87"),
    (7, "Databases and Access", 451, 566, "5 13-20 35 37-40 45-48 52-76 80"),
    (8, "Programming", 567, 626, "13-37 45-59"),
    (9, "Introduction to Cyber Security Concepts", 627, 655, "3 11-15 17 21-26"),
]
chapters = []
for number, title, start, end, ranges in boundaries:
    slides = []
    pages = []
    for group in ranges.split():
        parts = list(map(int, group.split("-")))
        slides.extend(range(parts[0], parts[-1] + 1))
        pages.extend(range(start + parts[0] - 1, start + parts[-1]))
    chapters.append(dict(number=number, title=title, start=start, end=end, total=end-start+1,
                         prioritySlides=slides, priorityPages=pages))
(ROOT / "data" / "chapters.json").write_text(json.dumps(chapters, indent=2) + "\n")
