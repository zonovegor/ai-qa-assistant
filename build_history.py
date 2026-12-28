"""Publish standalone Allure HTML from trusted main runs, never PR artifacts."""
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
from urllib.error import HTTPError
from urllib.request import urlopen
from zipfile import ZipFile

LIMIT = 20
ROOT = Path("site/allure")
BASE = "https://zonovegor.github.io/ai-qa-assistant/allure/"


def api(path):
    return subprocess.check_output(["gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/actions/{path}"], timeout=60)


def published(path):
    with urlopen(BASE + path + "?build=" + os.environ["GITHUB_RUN_ID"], timeout=30) as response:
        return response.read()


def entry(number, run_id, sha, results, report):
    if not report or not results:
        raise ValueError("Empty report")
    passed = sum(r["status"] == "passed" for r in results)
    date = max(r["stop"] for r in results)
    return dict(number=int(number), id=int(run_id), sha=sha[:7], time=date,
                passed=passed, total=len(results), digest=hashlib.sha256(report).hexdigest())


def save(item, content):
    n = int(item["number"])
    if hashlib.sha256(content).hexdigest() != item["digest"]:
        raise ValueError(f"Invalid digest for report {n}")
    folder = ROOT / str(n)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "index.html").write_bytes(content)


def previous(current):
    try:
        items = json.loads(published("history.json"))
    except HTTPError as err:
        if err.code != 404:
            raise
        items = []
    if items:
        for item in items:
            n = int(item["number"])
            if n < current:
                yield item, published(f"{n}/index.html")
        return

    # First deployment only. Prefer qa-report over temporary Pages artifacts.
    runs = json.loads(api("workflows/qa.yml/runs?branch=main&per_page=50"))["workflow_runs"]
    for run in sorted(runs, key=lambda r: r["run_number"], reverse=True):
        n = run["run_number"]
        if (n >= current or run["event"] not in ("push", "workflow_dispatch")
                or run["head_branch"] != "main" or run["head_repository"]["full_name"] != os.environ["GITHUB_REPOSITORY"]):
            continue
        artifacts = json.loads(api(f"runs/{run['id']}/artifacts"))["artifacts"]
        artifact = next((a for a in artifacts if a["name"] == "qa-report" and not a["expired"]), None)
        if not artifact:
            continue
        with ZipFile(io.BytesIO(api(f"artifacts/{artifact['id']}/zip"))) as archive:
            if "allure-report/index.html" not in archive.namelist():
                continue
            html = archive.read("allure-report/index.html")
            results = [json.loads(archive.read(f)) for f in archive.namelist()
                       if f.startswith("allure-results/") and f.endswith("-result.json")]
            yield entry(n, run["id"], run["head_sha"], results, html), html


def main():
    n = int(os.environ["GITHUB_RUN_NUMBER"])
    html = Path("results/allure-report/index.html").read_bytes()
    results = [json.loads(f.read_text()) for f in Path("results/allure-results").glob("*-result.json")]
    latest = entry(n, os.environ["GITHUB_RUN_ID"], os.environ["GITHUB_SHA"], results, html)
    save(latest, html)
    items = [latest]
    for item, content in previous(n):
        save(item, content)
        items.append(item)
        if len(items) == LIMIT:
            break
    data = json.dumps(items, separators=(",", ":"))
    (ROOT / "history.json").write_text(data)
    template = Path("history.html").read_text()
    (ROOT / "index.html").write_text(template.replace("/*RUNS*/[]", data.replace("<", r"\u003c")))
    print("Published runs:", [item["number"] for item in items])


if __name__ == "__main__":
    main()
