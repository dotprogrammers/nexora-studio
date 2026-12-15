#!/usr/bin/env python3
"""Offline acceptance for Studio service designs and starter archives (Python 3.9+)."""
import argparse
import json
import os
import shlex
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import BadZipFile

from contract import (BASE, ROOT, SAMPLE_DIGEST, archive, decode, encoded, normalize,
                      planner, require, sha, waves)
from scenarios import invalid_inputs, valid_inputs


def run_generator(command, timeout, report):
    def invoke(source, dest):
        # Only the locally trusted CLI is launched. Never use a shell, a command
        # from the spec or archive, credentials, captured project output or a network client.
        result = subprocess.run(command + ["--input", str(source), "--output", str(dest)],
                                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                cwd=ROOT, timeout=timeout, env={"PATH": os.environ.get("PATH", os.defpath),
                                "PYTHONDONTWRITEBYTECODE": "1", "PYTHONUTF8": "1", "LC_ALL": "C"})
        require(result.returncode >= 0, "generator terminated by signal")
        return result.returncode

    def record(label, test):
        try:
            detail = test()
            report["passed_cases"].append(label)
            if detail is not None:
                report["archives"][label] = detail
        except (ValueError, OSError, RuntimeError, BadZipFile, subprocess.TimeoutExpired, KeyError, TypeError) as error:
            report["failures"][label] = ("generator timed out" if isinstance(error, subprocess.TimeoutExpired)
                                         else str(error)[:240])

    def generation(name, raw):
        spec = normalize(raw)
        payload = encoded(spec)
        if name == "fieldwork":
            require(sha(payload) == SAMPLE_DIGEST, "published fieldwork fixture digest changed")
        with TemporaryDirectory(prefix="studio-qa-") as temp:
            directory = Path(temp)
            source = directory / "input data.json"
            source.write_bytes(payload)
            copies = []
            for index in (1, 2):
                dest = directory / ("starter %s.zip" % index)
                require(invoke(source, dest) == 0, "valid normalized input rejected")
                require(source.read_bytes() == payload, "input was modified")
                copies.append(archive(raw, dest))
            first, second = copies
            require(first["content_sha256"] == second["content_sha256"], "ZIP file names or contents changed on repeat")
            first["byte_identical"] = first["zip_sha256"] == second["zip_sha256"]
            require(set(directory.iterdir()) == {source, directory / "starter 1.zip", directory / "starter 2.zip"},
                    "unexpected output left in job directory")
            return first

    def refusal(payload, existing=False):
        with TemporaryDirectory(prefix="studio-qa-") as temp:
            directory = Path(temp)
            source, dest = directory / "spec.json", directory / "starter.zip"
            source.write_bytes(payload)
            if existing:
                dest.write_bytes(b"existing QA sentinel")
            require(invoke(source, dest) != 0, "expected a nonzero exit")
            require(source.read_bytes() == payload, "input was modified")
            if existing:
                require(dest.read_bytes() == b"existing QA sentinel", "existing output overwritten")
            else:
                require(not dest.exists() and not dest.is_symlink(), "invalid input left an output")
            require(set(directory.iterdir()) == ({source, dest} if existing else {source}), "unexpected files after refusal")

    for name, raw in valid_inputs():
        record(name, lambda: generation(name, raw))
    for name, payload in invalid_inputs():
        record("invalid/" + name, lambda: refusal(payload))
    payload = encoded(normalize(dict(valid_inputs())["single"]))
    record("existing-output", lambda: refusal(payload, True))


def load_spec(path):
    data = path.read_bytes()
    require(len(data) <= 65536, "blueprint exceeds the 64 KiB public input limit")
    return decode(data)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    subs = cli.add_subparsers(dest="mode", required=True)
    for mode in ("self-test", "generator", "planner", "archive"):
        parser = subs.add_parser(mode)
        parser.add_argument("--report", type=Path, help="Save a JSON receipt in a new file")
        if mode == "generator":
            parser.add_argument("--command", default="python3 -B delivery/blueprints/scaffold.py",
                                help="Locally trusted generator command, without --input/--output")
            parser.add_argument("--timeout", type=int, default=30, choices=range(1, 301), metavar="SECONDS")
        if mode in ("planner", "archive"):
            parser.add_argument("--spec", type=Path, required=True, help="Original synthetic blueprint")
        if mode == "planner":
            parser.add_argument("--result", type=Path, required=True, help="Raw result of Blueprint::analyze")
            parser.add_argument("--repeat", type=Path, help="Second result for a deterministic ordering check")
        if mode == "archive":
            parser.add_argument("--zip", type=Path, required=True)
    args = cli.parse_args()
    report = {"mode": args.mode, "passed_cases": [], "failures": {}, "archives": {},
              "runtime_verification": "none; no archived source executed"}
    try:
        if args.mode == "self-test":
            from regression import run
            report["oracle"] = run()
            run_generator([sys.executable, "-B", str(BASE / "fixture_generator.py")], 30, report)
        elif args.mode == "generator":
            command = shlex.split(args.command)
            require(bool(command), "empty generator command")
            if args.command == "python3 -B delivery/blueprints/scaffold.py":
                require((ROOT / "delivery/blueprints/scaffold.py").is_file(), "generator is not present")
            run_generator(command, args.timeout, report)
        elif args.mode == "planner":
            raw, result = load_spec(args.spec), decode(args.result.read_bytes())
            report["plan"] = planner(raw, result)
            if args.repeat:
                repeat = decode(args.repeat.read_bytes())
                planner(raw, repeat)
                require(result["waves"] == repeat["waves"], "build wave ordering changed on repeat")
            report["passed_cases"].append("planner")
        else:
            report["archives"]["provided"] = archive(load_spec(args.spec), args.zip)
            report["passed_cases"].append("archive")
    except (ValueError, OSError, RuntimeError, BadZipFile, KeyError, TypeError) as error:
        report["failures"][args.mode] = str(error)[:240]
    report["passed"] = bool(report["passed_cases"]) and not report["failures"]
    if args.report:
        with args.report.open("x", encoding="utf-8") as stream:
            json.dump(report, stream, indent=2)
            stream.write("\n")
    if "oracle" in report:
        print("Oracle:", json.dumps(report["oracle"]))
    if "plan" in report:
        print("Plan:", json.dumps(report["plan"]))
    for name, record in report["archives"].items():
        starters = [key for key, value in record["modes"].items() if value == "starter"]
        print(name, record["digest"], len(starters), "starters,", len(record["modes"]) - len(starters),
              "design-only,", len(record["waves"]), "computed waves, byte-identical:", record.get("byte_identical", "n/a"))
    for name, failure in report["failures"].items():
        print("FAIL", name, failure)
    print("PASS" if report["passed"] else "FAIL", args.mode, len(report["passed_cases"]), "passed,",
          len(report["failures"]), "failed. No generated source executed.")
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
