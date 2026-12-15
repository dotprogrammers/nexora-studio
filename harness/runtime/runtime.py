#!/usr/bin/env python3
"""Isolated, offline installer and launcher for the pinned official Cindy Host.

Python 3.9+ standard library only. Never downloads, installs a service, or logs in
automatically. Artifact ZIP identity is checked before parsing any package data.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent
LOCK = ROOT / "runtime.lock.json"
STATE = ROOT / ".state"


def load_lock():
    return json.loads(LOCK.read_text())


def digest(path):
    sha = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            sha.update(block)
    return sha.hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def relative_name(name):
    path = PurePosixPath(name)
    require(name and path.parts and not path.is_absolute() and ".." not in path.parts
            and "\\" not in name, "Unsafe archive path")
    return path


def private_dir(path):
    require(not path.is_symlink(), "Refusing a symlinked runtime directory")
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(path, 0o700)


def install(artifact, lock, state):
    artifact = Path(artifact).resolve(strict=True)
    require(digest(artifact) == lock["artifactSha256"], "Artifact ZIP SHA-256 mismatch")
    private_dir(state)
    release_name = "cindy-host-unversioned-{}-{}".format(lock["target"], lock["region"])
    destination = state / "releases" / lock["commit"] / lock["region"]
    require(not destination.exists(), "Release already installed; refusing to overwrite")
    private_dir(state / "releases")
    # Staging resides on the destination filesystem. No unverified executables run.
    with tempfile.TemporaryDirectory(prefix="install-", dir=state) as temporary:
        stage = Path(temporary)
        with zipfile.ZipFile(artifact) as archive:
            names = archive.namelist()
            require(len(names) == len(set(names)), "Duplicate ZIP entries")
            for item in archive.infolist():
                relative_name(item.filename)
                require(not stat.S_ISLNK(item.external_attr >> 16), "ZIP symlinks are unsupported")
            require("host-package-index.json" in names, "Missing upstream package index")
            index = json.loads(archive.read("host-package-index.json"))
            require(index["commit"] == lock["commit"] and index["target"] == lock["target"],
                    "Package index does not match the pinned source/target")
            matches = [a for a in index["archives"] if a["region"] == lock["region"]]
            require(len(matches) == 1, "Expected exactly one regional archive")
            entry = matches[0]
            require(entry["file"] == release_name + ".tar.gz", "Unexpected upstream archive filename")
            tar_path = stage / entry["file"]
            with archive.open(entry["file"]) as source, tar_path.open("wb") as target:
                shutil.copyfileobj(source, target)
        require(digest(tar_path) == entry["sha256"], "Regional TAR SHA-256 mismatch")
        unpacked = stage / "unpacked"
        unpacked.mkdir()
        with tarfile.open(tar_path, "r:gz") as archive:
            members = archive.getmembers()
            names = [m.name for m in members]
            require(len(names) == len(set(names)), "Duplicate TAR entries")
            for member in members:
                path = relative_name(member.name)
                require(path.parts[0] == release_name, "Unexpected TAR root")
                require(member.isdir() or member.isfile(), "TAR links and special files are unsupported")
            # All paths, types, roots and links checked above; preserve bundled executables.
            archive.extractall(unpacked, members=members)
        release = unpacked / release_name
        inventory_file = release / "SHA256SUMS.json"
        require(digest(inventory_file) == entry["inventorySha256"], "Inventory SHA-256 mismatch")
        inventory = json.loads(inventory_file.read_text())
        actual = {p.relative_to(release).as_posix() for p in release.rglob("*")
                  if p.is_file() and p != inventory_file}
        require(actual == set(inventory), "Package inventory has missing or extra files")
        for name, checksum in inventory.items():
            relative_name(name)
            require(digest(release / name) == checksum, "Package file SHA-256 mismatch: " + name)
        metadata = json.loads((release / "release.json").read_text())
        require(metadata.get("platform") == "linux" and metadata.get("arch") == "x64"
                and metadata.get("region") == lock["region"], "Release target/edition mismatch")
        require(metadata.get("version") == entry["version"], "Release version mismatch")
        require((release / "cindy-host").is_file() and os.access(release / "cindy-host", os.X_OK),
                "Missing executable cindy-host launcher")
        private_dir(destination.parent)
        release.rename(destination)
    receipt = {"commit": lock["commit"], "target": lock["target"], "region": lock["region"],
               "artifactSha256": lock["artifactSha256"], "release": str(destination)}
    (state / "installation.json").write_text(json.dumps(receipt, indent=2) + "\n")
    os.chmod(state / "installation.json", 0o600)
    return receipt


def host_env(state):
    # Keep the same system user/keyring, but never inherit another Cindy profile.
    env = dict(os.environ)
    for name in list(env):
        if name.startswith("CINDY_HOST_"):
            env.pop(name)
    for name in ("CINDY_HOST_OWNER", "XDT_OFFICIAL_SHARED_PROFILE", "NODE_OPTIONS", "NODE_PATH"):
        env.pop(name, None)
    env["CINDY_HOST_DATA_DIR"] = str(state / "profile")
    # Account endpoints are distributed with the verified build. The blank user profile has no endpoint.global.json.
    lock = load_lock()
    env["CINDY_HOST_ENDPOINT_DIR"] = str(state / "releases" / lock["commit"] / lock["region"] / "resources" / "config")
    env["XDT_USER_DATA_DIR"] = str(state / "profile")
    env["CINDY_HOST_REGION"] = "global"
    return env


def configure(state):
    private_dir(state)
    private_dir(state / "profile")
    config = {"runtime": "Cindy Host", "region": "global", "profile": str(state / "profile"),
              "listen": "upstream loopback default; no public reverse proxy configured"}
    file = state / "configuration.json"
    file.write_text(json.dumps(config, indent=2) + "\n")
    os.chmod(file, 0o600)
    return config


def launch(command, lock, state):
    require(platform.system() == "Linux" and platform.machine() in ("x86_64", "amd64"),
            "Pinned Host requires native Linux x64; no runtime was started")
    require(os.geteuid() != 0, "Run the Host as a dedicated ordinary user")
    receipt = json.loads((state / "installation.json").read_text())
    require(receipt["commit"] == lock["commit"] and receipt["artifactSha256"] == lock["artifactSha256"],
            "Installation receipt differs from the runtime lock")
    expected = state / "releases" / lock["commit"] / lock["region"]
    require(Path(receipt["release"]).resolve() == expected.resolve(), "Unexpected installation path")
    configure(state)
    args = [str(expected / "cindy-host"), command]
    if command == "status":
        args.append("--json")
    elif command == "login":
        args.extend(["--region=global", "--no-open"])
    # No shell interpolation; foreground serve remains owned by the calling process/service.
    return subprocess.call(args, cwd=state, env=host_env(state))


def doctor(lock, state):
    return {"runtime": lock["runtime"], "commit": lock["commit"], "target": lock["target"],
            "platformSupported": platform.system() == "Linux" and platform.machine() in ("x86_64", "amd64"),
            "artifactInstalled": (state / "installation.json").is_file(),
            "secretToolAvailable": shutil.which("secret-tool") is not None,
            "profile": str(state / "profile"),
            "profileCreated": (state / "profile").is_dir(),
            "loginChecked": False, "modelInferenceChecked": False,
            "note": "No keyring, credentials, profile tokens or network endpoints were read."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["doctor", "configure", "install", "serve", "status", "stop", "login"])
    parser.add_argument("--artifact", type=Path, help="Original ZIP for the exact pinned GitHub Actions artifact")
    args = parser.parse_args()
    lock = load_lock()
    if args.command == "doctor":
        result = doctor(lock, STATE)
    elif args.command == "configure":
        result = configure(STATE)
    elif args.command == "install":
        require(args.artifact is not None, "install requires --artifact <original artifact ZIP>")
        result = install(args.artifact, lock, STATE)
    else:
        return launch(args.command, lock, STATE)
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    os.umask(0o077)
    try:
        sys.exit(main())
    except (ValueError, OSError, KeyError, tarfile.TarError, zipfile.BadZipFile) as error:
        print("Cindy Host setup: " + str(error), file=sys.stderr)
        sys.exit(2)
