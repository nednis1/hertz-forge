"""Helpers for invoking Node against mobile/app/js modules in parity tests."""

import json
import subprocess
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
MOBILE_APP = REPO_ROOT / "mobile" / "app"


def run_node_json(js_source: str, payload=None):
    """Execute a Node script with JSON on stdin and parse JSON from stdout."""
    proc = subprocess.run(
        ["node", "-e", js_source],
        input=json.dumps(payload) if payload is not None else "",
        text=True,
        capture_output=True,
        cwd=REPO_ROOT,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"Node helper failed (exit {proc.returncode}):\n"
            f"STDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}"
        )
    return json.loads(proc.stdout)
