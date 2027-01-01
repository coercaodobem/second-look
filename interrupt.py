"""Reproduce the demo against current public sources in a fresh checkout."""
import json
import os
from pathlib import Path
import subprocess
import sys


ENV = {
    "HOME": str(Path.cwd()),
    "PATH": os.environ["PATH"],
    "OLLAMA_HOST": "http://127.0.0.1:11434",
}
EXAMPLES = [
    "desk-sharpe-climb-20261224",
    "best-curling-game-20261228-2125",
]


def receipts():
    paths = sorted(Path(".secondlook").glob("?" * 64 + ".json"))
    return [json.loads(p.read_text()) for p in paths]


def run(args):
    proc = subprocess.run(
        ["node", "run.mjs", *args], env=ENV, capture_output=True, text=True, timeout=300
    )
    print(proc.stdout, end="")
    proc.check_returncode()
    return proc.stdout


def verify(items):
    if Path(".secondlook").exists() or Path(".omega").exists():
        raise SystemExit("Use a fresh working directory without prior jobs or keys.")
    if len(items) != 2 or items[0] == items[1]:
        raise SystemExit("Provide two different open competition slugs.")
    with subprocess.Popen(
        ["node", "run.mjs", *items], env=ENV, stdout=subprocess.PIPE, text=True
    ) as child:
        try:
            if not child.stdout.readline().startswith("Saved request:"):
                raise RuntimeError("Missing durable request.")
            for slug in items[:1]:
                line = child.stdout.readline()
                print(line, end="", flush=True)
                if not line.startswith(slug + " queued "):
                    raise RuntimeError("Review source availability before testing recovery.")
            child.kill()
            print("Interrupted collection",child.wait())
        finally:
            if child.poll() is None:
                child.kill()
    with subprocess.Popen(["node","run.mjs"],env=ENV,stdout=subprocess.PIPE,text=True) as child:
        try:
            if "2 inputs, 1 already checked" not in child.stdout.readline():
                raise RuntimeError("Missing collection checkpoint")
            if not child.stdout.readline().startswith(items[1]+" queued "):
                raise RuntimeError("Did not resume at the second input")
            if not child.stdout.readline().startswith("running "):
                raise RuntimeError("No active work observed.")
            child.kill()
            print("Interrupted worker", child.wait())
        finally:
            if child.poll() is None:
                child.kill()


    run([])
    first = receipts()
    if len(first) != 2 or not any(x["recovered"] for x in first):
        raise RuntimeError("Missing reports or no evidence of recovery.")
    replay = run(items)
    if replay.count(" reused ") != 2 or first != receipts():
        raise RuntimeError("Evidence changed or the worker duplicated a report.")
    print("PASS: two reports after restart, no duplicates after replay.")


if __name__ == "__main__":
    verify(sys.argv[1:] or EXAMPLES)
