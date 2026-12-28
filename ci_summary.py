"""Summarize both JUnit files, including failed and missing suites."""
import os
import sys
from pathlib import Path
from xml.etree import ElementTree as ET


def summarize(path, label):
    try:
        cases = list(ET.parse(path).iter("testcase"))
    except (OSError, ET.ParseError):
        cases = []
    if not cases:
        return f"{label} — нет результатов", False
    failed = [case for case in cases if case.find("failure") is not None
              or case.find("error") is not None]
    skipped = sum(case.find("skipped") is not None for case in cases)
    passed = len(cases) - len(failed) - skipped
    line = f"{label} — {passed}/{len(cases)}"
    if failed:
        line += f", ошибок {len(failed)} ({failed[0].get('name', '?')[:90]})"
    if skipped:
        line += f", пропущено {skipped}"
    return " ".join(line.splitlines()), passed == len(cases)


if __name__ == "__main__":
    results = [summarize("node.xml", "Node.js"), summarize("ui.xml", "Chromium")]
    summary = " · ".join(line for line, _ in results)
    print(summary)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as output:
            print(summary, file=output)
    sys.exit(0 if all(ok for _, ok in results) else 1)
