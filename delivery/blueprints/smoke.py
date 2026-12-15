#!/usr/bin/env python3
"""Exercise only the generator's fixed, fictional examples. No caller-supplied source."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
RUNTIMES = ("php", "python", "node", "ruby", "go", "java", "dotnet", "rust")


def free_range(count):
    for _ in range(50):
        sockets = []
        try:
            for i in range(count):
                sock = socket.socket()
                sockets.append(sock)
                sock.bind(("127.0.0.1", 0 if i == 0 else base + i))
                if not i:
                    base = sock.getsockname()[1]
                    if base + count > 65536:
                        raise OSError()
            return base
        except PermissionError:
            raise
        except OSError:
            continue
        finally:
            for sock in sockets:
                sock.close()
    raise RuntimeError("no free loopback port range")


def smoke(stacks):
    # Declare the dependency chain out of order so input order cannot mask a bad launcher.
    names = ["sample-" + stack for stack in stacks]
    spec = {"schema": "studio.project/v1", "targets": ["linux", "windows", "macos", "containers"],
            "services": [{"id": names[i], "stack": stacks[i], "dependsOn": names[max(i - 1, 0):i]}
                         for i in reversed(range(len(stacks)))]}
    with TemporaryDirectory(prefix="studio-blueprint-test-") as temp:
        root = Path(temp)
        (root / "input.json").write_text(json.dumps(spec), encoding="utf-8")
        archive = root / "starter.zip"
        subprocess.run([sys.executable, "-B", str(HERE / "scaffold.py"), "--input", str(root / "input.json"),
                        "--output", str(archive)], check=True, timeout=15)
        with ZipFile(archive) as z:
            manifest = json.loads(z.read("manifest.json"))
            for path, expected in manifest["files"].items():
                if hashlib.sha256(z.read(path)).hexdigest() != expected:
                    raise RuntimeError("starter integrity check failed")
            # Only the archive we just generated from the fixed fixture can reach this point.
            z.extractall(root)
        base = free_range(len(stacks))
        process = subprocess.Popen([sys.executable, "-B", "local.py", "check", "--base-port", str(base)],
                                   cwd=root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   text=True, start_new_session=(os.name == "posix"))
        try:
            output, _ = process.communicate(timeout=180 * len(stacks))
        except subprocess.TimeoutExpired:
            if os.name == "posix":
                os.killpg(process.pid, signal.SIGTERM)
            else:
                process.terminate()
            process.wait(timeout=15)
            raise
        print(output, end="")
        for offset in range(len(stacks)):
            with socket.socket() as sock:
                sock.settimeout(.5)
                if sock.connect_ex(("127.0.0.1", base + offset)) == 0:
                    raise RuntimeError("service still listening after checks")
        if process.returncode:
            raise SystemExit(process.returncode)
        started = [line.split()[1] for line in output.splitlines() if line.startswith("READY ")]
        if started != names or output.count("17 HTTP contract checks passed") != len(names):
            raise RuntimeError("unexpected check count or dependency order")
        if "Verified %d dependency handoff(s)." % (len(names) - 1) not in output:
            raise RuntimeError("missing dependency handoffs")
        print("Verified dependency order and closed %d loopback ports." % len(stacks))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stack", choices=RUNTIMES, action="append", help="repeat for a dependency chain")
    selection = parser.parse_args().stack or list(RUNTIMES[:4])
    if len(set(selection)) != len(selection):
        parser.error("select each runtime once")
    smoke(selection)
