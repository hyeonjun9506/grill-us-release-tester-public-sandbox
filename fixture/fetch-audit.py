"""Fetch public sandbox evidence with a read-only token. Store bounded bytes for the login step."""
import io
import json
import os
from pathlib import Path
import re
import subprocess
import zipfile

repo = os.environ["GITHUB_REPOSITORY"]
run = os.environ["AUDIT_RUN"]
if not re.fullmatch(r"[0-9]+", run):
    raise SystemExit("Invalid audit run")

def gh(*args):
    return subprocess.check_output(["gh", *args], timeout=90)

def api(suffix):
    return gh("api", f"repos/{repo}/{suffix}")

meta = json.loads(api(f"actions/runs/{run}"))
if meta["path"] != ".github/workflows/release-tester.yml" or meta["status"] != "completed":
    raise SystemExit("Expected a completed sandbox release test")
channels = {"logs": [gh("run", "view", run, "--repo", repo, "--log")], "artifact": [], "summary": [], "pr": []}
attempt = meta["run_attempt"]
artifacts = json.loads(api(f"actions/runs/{run}/artifacts"))["artifacts"]
for prefix in ["release-tester-output", "release-tester-gate"]:
    item = next(a for a in artifacts if a["name"] == f"{prefix}-{attempt}")
    if item["size_in_bytes"] > 20000000:
        raise SystemExit("Oversize audit input")
    with zipfile.ZipFile(io.BytesIO(api(f"actions/artifacts/{item['id']}/zip"))) as archive:
        if sum(z.file_size for z in archive.infolist()) > 30000000:
            raise SystemExit("Oversize audit content")
        summary_name = "sandbox-test-summary.md" if prefix.endswith("output") else "sandbox-publish-summary.md"
        channels["summary"].append(archive.read(summary_name))
        for entry in archive.infolist():
            if not entry.is_dir():
                channels["artifact"].append(archive.read(entry))
prs = json.loads(api("pulls?state=all&per_page=100"))
for pr in prs:
    channels["pr"].append(((pr["title"] or "") + "\n" + (pr["body"] or "")).encode())
    files = json.loads(api(f"pulls/{pr['number']}/files?per_page=100"))
    for file in files:
        if re.fullmatch(r"release-tests/cases/[a-z0-9-]+\.md", file["filename"]):
            blob = json.loads(api(f"git/blobs/{file['sha']}"))
            import base64
            channels["pr"].append(base64.b64decode(blob["content"]))
out = Path(os.environ["RUNNER_TEMP"]) / "fixture-audit"
out.mkdir(mode=0o700)
for name, values in channels.items():
    (out / name).write_bytes(b"\0".join(values))
(out / "run").write_text(run)
