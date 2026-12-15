"""Run the local, pure PHP planner twice per valid synthetic fixture, without booting Laravel."""
import json
import os
import subprocess

from contract import ROOT, SAMPLE_DIGEST, decode, encoded, planner, require
from scenarios import valid_inputs

BRIDGE = r"""
require 'api/app/Studio.php';
require 'api/app/Engineering/Planner/Acceptance.php';
require 'api/app/Engineering/Blueprint.php';
echo json_encode(\App\Engineering\Blueprint::fromJson(stream_get_contents(STDIN)), JSON_THROW_ON_ERROR);
"""


def invoke(raw):
    result = subprocess.run(["php", "-n", "-r", BRIDGE], input=encoded(raw), cwd=ROOT, timeout=20,
                            env={"PATH": os.environ.get("PATH", os.defpath)}, capture_output=True)
    require(result.returncode == 0, "local PHP planner exited with status %d" % result.returncode)
    return decode(result.stdout)


if __name__ == "__main__":
    for name, raw in valid_inputs():
        first, second = invoke(raw), invoke(raw)
        receipt = planner(raw, first)
        planner(raw, second)
        require(first["waves"] == second["waves"], "non-deterministic build waves")
        require(name != "fieldwork" or receipt["digest"] == SAMPLE_DIGEST, "fieldwork digest drift")
        print(name, json.dumps(receipt, separators=(",", ":")), flush=True)
