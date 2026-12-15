"""Run the generated, reviewed examples on loopback. No package installs."""
import argparse
import http.client
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parent
# Fixed by the validated generator. Never load commands or paths from blueprint.json.
PLAN = []  # @@PLAN@@


def command(stack, port, work, output, env):
    simple = {
        "python": [sys.executable, "-B", "server.py"],
        "node": ["node", "server.js"],
        "php": ["php", "-S", "127.0.0.1:%d" % port, "router.php"],
        "java": ["java", "Main.java"],
        "ruby": ["ruby", "server.rb"],
    }
    if stack in simple:
        return simple[stack]
    binary = output / ("service.exe" if os.name == "nt" else "service")
    output.mkdir()
    if stack == "go":
        build = ["go", "build", "-o", str(binary), "main.go"]
    elif stack == "rust":
        build = ["rustc", "--edition=2021", "main.rs", "-o", str(binary)]
    elif stack == "dotnet":
        build = ["dotnet", "build", "Service.csproj",
                 "--disable-build-servers", "-o", str(output)]
    else:
        raise RuntimeError("no local runtime")
    subprocess.run(build, cwd=work, env=env, check=True, timeout=120)
    return ["dotnet", str(output / "Service.dll")] if stack == "dotnet" else [str(binary)]


def ready(process, port, name):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(name + " stopped before readiness. Check its runtime and port.")
        connection = http.client.HTTPConnection("127.0.0.1", port, timeout=1)
        try:
            connection.request("GET", "/ready")
            response = connection.getresponse()
            if response.status == 200 and json.loads(response.read(1024)) == {"service": name, "status": "ready"}:
                return
        except (OSError, ValueError, http.client.HTTPException):
            pass
        finally:
            connection.close()
        time.sleep(.08)
    raise RuntimeError(name + " did not become ready")


def exchange(port, method, path, body=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
    try:
        conn.request(method, path, body=body, headers={"Content-Type": "text/plain"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("integration response failed for " + path)
        return json.loads(response.read(65536))
    finally:
        conn.close()


def check_edges(active, ports):
    # The integration driver makes the two calls. These are example estimates,
    # not an implicit production API or direct service-to-service RPC.
    count = 0
    for row in active:
        for dependency in row["dependsOn"]:
            upstream = exchange(ports[dependency], "GET", "/work-items")
            open_items = [item for item in upstream["items"] if item["state"] == "open"]
            minutes = len(open_items) * 20
            result = exchange(ports[row["id"]], "POST", "/estimates", str(minutes))
            if result != {"minutes": minutes, "blocks": (minutes + 14) // 15}:
                raise RuntimeError("estimate mismatch for " + row["id"])
            count += 1
    print("Verified %d dependency handoff(s)." % count, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("check", "serve"))
    parser.add_argument("--only", action="append", default=[], help="include this service and all its dependencies")
    parser.add_argument("--base-port", type=int, default=18100)
    args = parser.parse_args()
    index = {s["id"]: s for s in PLAN}
    if not 1024 <= args.base_port <= 65535 - len(PLAN) + 1:
        parser.error("base port must allow the entire allocated port range")
    selected = set()

    def include(name):
        if name not in index:
            parser.error("unknown service")
        if name in selected:
            return
        selected.add(name)
        for dependency in index[name]["dependsOn"]:
            include(dependency)

    for name in args.only or list(index):
        include(name)
    active = [s for s in PLAN if s["id"] in selected and s["mode"] == "starter"]
    skipped = [s["id"] for s in PLAN if s["id"] in selected and s["mode"] != "starter"]
    if skipped:
        print("Design only, excluded from execution: " + ", ".join(skipped), flush=True)
    if not active or (args.only and skipped):
        parser.error("no complete runnable selection")
    ports = {s["id"]: args.base_port + s["offset"] for s in active}
    for port in ports.values():
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", port))
    processes = {}
    with tempfile.TemporaryDirectory(prefix="studio-build-") as temp:
        try:
            for s in active:
                name = s["id"]
                for dependency in s["dependsOn"]:
                    ready(processes[dependency], ports[dependency], dependency)
                work = ROOT / "services" / name
                env = dict(os.environ, HOST="127.0.0.1", PORT=str(ports[name]), GOPROXY="off",
                           GOTOOLCHAIN="local", GOSUMDB="off", GOWORK="off",
                           DOTNET_CLI_TELEMETRY_OPTOUT="1", DOTNET_NOLOGO="1",
                           DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE="1")
                for dependency in s["dependsOn"]:
                    env["DEP_" + dependency.replace("-", "_").upper() + "_URL"] = "http://127.0.0.1:%d" % ports[dependency]
                cmd = command(s["stack"], ports[name], work, Path(temp) / name, env)
                processes[name] = subprocess.Popen(cmd, cwd=work, env=env, stdin=subprocess.DEVNULL,
                                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                ready(processes[name], ports[name], name)
                print("READY %s http://127.0.0.1:%d" % (name, ports[name]), flush=True)
            if args.mode == "check":
                for s in active:
                    name = s["id"]
                    subprocess.run([sys.executable, "-B", "check_http.py", "--port", str(ports[name])],
                                   cwd=ROOT / "services" / name, check=True, timeout=30)
                check_edges(active, ports)
                print("Local checks passed for %d service(s)" % len(active), flush=True)
            else:
                while all(p.poll() is None for p in processes.values()):
                    time.sleep(.5)
                raise RuntimeError("a service stopped unexpectedly")
        finally:
            for process in reversed(list(processes.values())):
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()


if __name__ == "__main__":
    def stop(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, stop)
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        sys.exit("Local start/check failed: " + str(exc))
