"""Synthetic writer for self-tests only. The inert source markers are never run."""
import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from contract import LANGUAGES, decode, encoded, normalize, sha, waves


def build(spec):
    files = {"blueprint.json": encoded(spec), "README.md": b"Synthetic test fixture only"}
    rows = []
    available = set()
    by_id = {s["id"]: s for s in spec["services"]}
    for wave in waves(spec["services"]):
        for name in wave:
            s = by_id[name]
            if (s["stack"] in LANGUAGES and s["protocol"] == "http" and
                    set(s["dependsOn"]) <= available and
                    set(spec["targets"]) & {"linux", "macos", "windows", "containers"}):
                available.add(name)
    for row in spec["services"]:
        stack = row["stack"]
        mode = "starter" if row["id"] in available else "design-only"
        rows.append({"id": row["id"], "stack": stack, "mode": mode})
        prefix = "services/" + row["id"] + "/"
        files[prefix + "README.md"] = (mode + " synthetic fixture").encode()
        if mode == "starter":
            files[prefix + "example" + LANGUAGES[stack][0]] = b"INERT QA MARKER ONLY"
    manifest = {"schema": "studio.starter/v1", "digest": sha(encoded(spec)), "services": rows,
                "waves": waves(spec["services"])}
    seal(files, manifest)
    return files


def seal(files, manifest):
    manifest["files"] = {k: sha(v) for k, v in files.items() if k != "manifest.json"}
    files["manifest.json"] = encoded(manifest)


def write(path, data):
    with ZipFile(path, "x") as archive:
        for name, content in sorted(data.items()):
            archive.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        write(args.output, build(normalize(decode(args.input.read_bytes()))))
    except (ValueError, FileExistsError):
        raise SystemExit(2)
