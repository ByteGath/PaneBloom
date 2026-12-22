"""Package only the offline editor, original examples and license."""
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
version = json.loads((ROOT / "package.json").read_text(encoding="utf8"))["version"]
assert re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version)
name = f"PaneBloom-{version}"
paths = [
    "PaneBloom.html",
    "examples/Studio-mixer.panebloom.json",
    "examples/Focus-mode.panebloom.json",
    "examples/Daylight.panebloom.json",
    "examples/Studio-mixer.html",
    "examples/PaneBloomView.jsx",
    "examples/Studio-mixer.xaml",
    "examples/Studio-mixer.axaml",
]
files = {p: (DIST / p).read_bytes() for p in paths}
files["LICENSE"] = (ROOT / "LICENSE").read_bytes()
files["Start here.txt"] = (ROOT / "docs" / "start.txt").read_bytes()
for file, data in files.items():
    assert data and b"\x00" not in data
    text = data.decode("utf8")
    assert not re.search(r"(?i)(?:[A-Z]:\\|[A-Z]:/Users/|\.t3/userdata|file:///|github_pat_|ghp_[\da-z]{30})", text), file
    if file.endswith(".html"):
        assert not re.search(r'<script\s+src=|<link\s+rel="stylesheet"|<iframe|@import|\bfetch\s*\(|WebSocket\s*\(', text, re.I), file

target = DIST / (name + ".zip")
with ZipFile(target, "w") as archive:
    for file, body in sorted(files.items()):
        archive.writestr(ZipInfo(name + "/" + file), body, compress_type=ZIP_DEFLATED)

with ZipFile(target) as archive:
    assert archive.testzip() is None
    assert len(archive.namelist()) == len(files)
    for file, body in files.items():
        assert archive.read(name + "/" + file) == body

for item in (DIST / "PaneBloom.html", target):
    print(hashlib.sha256(item.read_bytes()).hexdigest(), item.name)
