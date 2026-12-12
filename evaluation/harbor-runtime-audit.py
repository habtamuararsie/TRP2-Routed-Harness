from __future__ import annotations

import json
import os
import shutil
import subprocess


def run_read_only(command: list[str]) -> dict[str, object]:
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=30)
        return {
            "returncode": result.returncode,
            "stdout": result.stdout.strip(),
            "stderr": result.stderr.strip(),
        }
    except (OSError, subprocess.SubprocessError) as exc:
        return {"returncode": None, "stdout": "", "stderr": str(exc)}


harbor = shutil.which(os.environ.get("HARBOR_PATH", "harbor"))
docker = shutil.which("docker")
report: dict[str, object] = {
    "status": "NOT_RUNTIME_VERIFIED",
    "harborInstalled": harbor is not None,
    "dockerClientAvailable": docker is not None,
    "dockerDaemonReachable": False,
    "providerCalls": 0,
    "credentialsRead": False,
}

if harbor:
    report["harborVersion"] = run_read_only([harbor, "--version"])
if docker:
    docker_info = run_read_only([docker, "info", "--format", "{{json .ServerVersion}}"])
    report["dockerInfo"] = docker_info
    report["dockerDaemonReachable"] = docker_info["returncode"] == 0

print(json.dumps(report, indent=2))
