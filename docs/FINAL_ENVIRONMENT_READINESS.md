# Final Challenge Environment Readiness Check — TRP2 Week 1: The Routed Harness

**Initial Baseline Date:** 2026-12-09 (Pre-setup Windows host inspection)  
**Latest Verified Setup Date:** 2026-12-09 (Updated with Harbor 0.28.0 + Pi 1.8.0 install-only container verification)  
**Workspace:** `C:\Users\habta\OneDrive\Documents\GitHub\TRP2-Routed-Harness`  
**Prior Context Inspected:** [README.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/README.md), [POLICY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/POLICY.md), [DESIGN.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/DESIGN.md), [HELDOUT.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/HELDOUT.md), [REPLAY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/REPLAY.md), [RESULTS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/RESULTS.md), [FAILURES.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/FAILURES.md), [CLAIMS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/CLAIMS.md), [MEMO.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/MEMO.md), [KNOWN_GAPS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/KNOWN_GAPS.md), [PROJECT_STATUS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/PROJECT_STATUS.md), [docs/NEXT_WORK_WHILE_PUBLICATION_PENDING.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/NEXT_WORK_WHILE_PUBLICATION_PENDING.md), and [docs/OFFLINE_IMPLEMENTATION_PLAN.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/OFFLINE_IMPLEMENTATION_PLAN.md).

---

## Decision

**Can Final Challenge environment work and plugin development begin?** **PARTIALLY READY — Infrastructure & Harbor-Pi Install Verified (`PASS — Pi 1.8.0 installed inside Harbor container`); Runtime Execution Still `BLOCKED` / `NOT YET TESTED`.**

- **Infrastructure & Container Install Verified (as of 9 December 2026):** The prior **WSL 2 + Docker Desktop + Python/`uv` + Harbor** environment blockers have been resolved, **Docker container pull and execution verified** via `docker run --rm hello-world`, and a controlled **`install_only: true`** Harbor `0.28.0` run completed with verdict **`PASS — Pi 1.8.0 installed inside Harbor container`** (`agent_info: {"name": "pi", "version": "1.8.0", "model_info": null}`, `agent_execution: null`, `verifier: null`, `n_errored_trials: 0`). **WSL 2 + Ubuntu 24.04 LTS**, **Docker Desktop `4.102.0` / Docker Engine `29.10.1`**, **Node.js `22.23.5` / `npm 11.19.0`**, **Python `3.12.3`**, **`uv 0.13.13`**, and **Harbor `0.28.0`** are **Installed** and **Verified** with sufficient memory (`7.5 GiB` visible in WSL, `6.9 GiB` available, `2 GiB` swap; `8,025,190,400` bytes Docker memory) and disk (`954 GB` Ubuntu, `126 GB` Windows `C:`), exceeding the `>= 4 GB` RAM and `~30 GB` disk baselines in [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) (p. 6).
- **Critical Non-Claims & Runtime Boundaries:**
  - **The `hello-world` smoke test verifies Docker pull/container execution only — it does NOT verify Harbor.**
  - **The Harbor `install_only: true` PASS verifies container setup + `@earendil-works/pi-coding-agent@1.8.0` installation only — it does NOT mean Pi routing, plugin loading in Harbor, `pi.setModel`, model calls, or SWE-rebench evaluation have been tested.**
  - **No provider credentials have been configured.**
  - **No model call, benchmark, SWE-rebench run, routing test, or provider connection has succeeded or been executed.**
  - **Pi was NOT installed on the Ubuntu host** (`command -v pi` absent); temporary fixture `/tmp/trp2-harbor-pi-install-check/` and its test container/image were cleaned up after verification.
  - **Harbor MCP Constraint (`Source-inspected`):** Harbor's MCP adapter requires Pi `>=0.84.1` and `<0.86.0`; **do not configure Harbor MCP integration with Pi `1.8.0`.**
  - **Code & Interim Status:** `src/`, `policy/`, `tests/`, `runs/`, `traces/`, `receipts/`, and `evaluation/` remain empty (`0` files); `.git` remains uninitialized; Sim Hours world `software/habtamuararsie-copperline-agent-platform` remains awaiting publication (`0/3` scenarios admitted).

---

## Readiness Matrix by Verification Category

| Area | Installed | Verified | Source-Inspected | Not Yet Tested | Blocked or Pending |
|---|---|---|---|---|---|
| **Windows & WSL2 (`Ubuntu 24.04 LTS`, user `black-hat`)** | WSL2, Ubuntu 24.04 LTS | Operational; Docker Desktop WSL integration enabled; `black-hat` in `docker` group (new session confirmed) | — | — | None |
| **Ubuntu Resources & Toolchains** | Python `3.12.3`, Node.js `22.23.5`, npm `11.19.0`, `uv 0.13.13`, Harbor `0.28.0` | `7.5 GiB` RAM (`6.9 GiB` free), `2 GiB` swap, `22` CPU cores, `954 GB` Ubuntu disk free, `126 GB` Windows `C:` free | — | Host Windows `v24.21.0` vs WSL `22.23.5` parity in plugin build scripts | None for baseline capacity |
| **Docker Runtime (`Desktop 4.102.0` / `Engine 29.10.1`)** | Docker Desktop `4.102.0`, Docker Engine `29.10.1`, `hello-world:latest` (`amd64`) | **Container pull and execution verified** via `docker run --rm hello-world` and Harbor `ubuntu:24.04` temporary task container (`task__4ft6h5u__env-main:latest`, cleaned up afterward; `hello-world:latest` preserved); Linux client & server verified from Ubuntu; `linux/amd64` (`x86_64`); `8,025,190,400` bytes memory; `22` CPUs; `overlayfs`; `/var/lib/docker` | — | SWE-rebench task containers and live agent execution *(the `hello-world` and `install_only` tests do not verify agent execution or benchmarks)* | Zero SWE-rebench runs executed; no provider credentials configured |
| **Harbor & Pi Integration (`Harbor 0.28.0`)** | Harbor `0.28.0` CLI in Ubuntu; `@earendil-works/pi-coding-agent@1.8.0` **verified in Harbor container** (`install_only: true`, temp container cleaned up; `HOST_PI_ABSENT` on Ubuntu host) | **`PASS — Pi 1.8.0 installed inside Harbor container`** via `harbor run ... --install-only --skip-credential-checks --yes` (`n_completed_trials: 1`, `n_errored_trials: 0`, `agent_info: {"name": "pi", "version": "1.8.0", "model_info": null}`); `@earendil-works/pi-coding-agent@1.8.0` requires Node `>=22.19.0` (satisfied by `22.23.5`) | Built-in Harbor Pi agent schema & installed Pi adapter source: uses pinned `version` option, installs `curl` + `nvm v0.40.2` + Node `22`, runs `npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.8.0 && pi --version`; MCP adapter requires Pi `>=0.84.1` and `<0.86.0` | Mid-run `pi.setModel` next-call test (`REQ-10`); compaction & thinking-block test (`REQ-06`); Harbor plugin-load trace (`REQ-11`); live routing/model calls; do **not** configure Harbor MCP with Pi `1.8.0` | Model pool + `Prompt caching prices A/B` (`GAP-006`), provider credentials (`0` configured), reasoning-effort cache check (`REQ-12`) |
| **Workspace, Plugin Code & Evaluations** | Clean scaffold (`14` root docs, `10` dirs) | `.git` absent; `src/`, `policy/`, `tests/`, `runs/`, `traces/`, `receipts/`, `evaluation/` empty (`0` files) | [docs/OFFLINE_IMPLEMENTATION_PLAN.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/OFFLINE_IMPLEMENTATION_PLAN.md) | All offline Node tests (`policy-floor`, `engine-swap`, `economics`, `trace-replay`), any model call, any SWE-rebench run, any routing test | **Blocked on:** model pool/pricing (`GAP-006`), Engine #2 choice (`GAP-007`), thresholds (`GAP-008`), Friday held-out draw (`GAP-010`), Sim Hours world publication (`0/3` admitted) |

---

## Detailed Environment Checks (Latest State as of 2026-12-09)

### 1. Windows & WSL2 — **`READY`** *(Installed & Verified)*
- **Installed & Verified Evidence (9 December 2026):**
  - WSL2 is installed and operational.
  - **Ubuntu 24.04 LTS** is installed; active Linux user is `black-hat`.
  - Docker Desktop WSL integration is enabled.
  - `black-hat` was added to the `docker` group, and a fresh WSL session confirmed `docker` group membership.
- **Smallest Next Action:** None for WSL2 setup itself; use the Ubuntu `black-hat` environment for container and Harbor verification.

---

### 2. Ubuntu System Resources & Runtimes — **`READY`** *(Installed & Verified)*
- **Installed & Verified Evidence (9 December 2026):**
  - **Runtimes & CLIs in Ubuntu:** Python **`3.12.3`**, Node.js **`22.23.5`**, npm **`11.19.0`**, `uv` **`0.13.13`**, Harbor **`0.28.0`**.
  - **Memory & Swap visible in WSL:** **`7.5 GiB`** total, **`6.9 GiB`** available at time of measurement; **`2 GiB`** swap.
  - **Compute & Filesystems:** **`22`** CPU cores visible in WSL; **`954 GB`** available on the Ubuntu filesystem; **`126 GB`** available on the Windows `C:` filesystem at measurement.
- **Assessment:** Satisfies the resource requirements (`>= 4 GB` container RAM, `~30 GB` disk) from [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) (p. 6).
- **Not Yet Tested / Pending:** No benchmark container load or multi-task disk growth has been measured yet.

---

### 3. Docker Desktop & Engine — **`READY` (Container Pull and Execution Verified)** / **`NOT YET TESTED` (Harbor & Pi Containers)**
- **Installed & Verified Evidence (9 December 2026):**
  - **Docker Desktop:** **`4.102.0`**
  - **Docker Engine:** **`29.10.1`**
  - **Daemon & Runtime Configuration:** Both Linux client and server verified from Ubuntu; architecture **`linux/amd64`** (Docker reports **`x86_64`**); Docker memory **`8,025,190,400` bytes**; CPUs **`22`**; storage driver **`overlayfs`**; Docker root **`/var/lib/docker`** (initial pre-smoke-test state had `0` images, containers, volumes, and build cache).
  - **Docker Smoke Test (`2026-12-09`) — Container Pull and Execution Verified:**
    - **Command:** `docker run --rm hello-world`
    - Pulled **`hello-world:latest`** (`amd64`) successfully from Docker Hub.
    - Created and started the Linux container successfully.
    - Container printed **`Hello from Docker!`**.
    - `--rm` removed the container cleanly after execution.
- **Not Yet Tested (Explicit Distinctions):**
  - **The `hello-world` test verifies Docker Hub pull and Linux container execution only — it does NOT verify Harbor.**
  - **Pi has NOT yet been installed inside a Harbor container.**
  - **No provider credentials, model calls, routing tests, or benchmarks have been run (`REQ-10`, `REQ-11`).**
- **Smallest Next Action:** Run an isolated container verification for Harbor + pinned `@earendil-works/pi-coding-agent` (`REQ-10`, `REQ-11`) once model pool, pricing (`GAP-006`), and isolated test credentials are prepared.

---

### 4. Harbor & Pi Integration — **`PASS — Pi 1.8.0 installed inside Harbor container`** / **`NOT YET TESTED` (Plugin, Model Calls & Benchmarks)**
- **Installed & Verified:**
  - **Harbor `0.28.0`** installed and CLI verified in Ubuntu.
  - **npm Registry Check:** Package **`@earendil-works/pi-coding-agent@1.8.0`** exists in npm and specifies Node.js **`>=22.19.0`**, which Ubuntu's installed **Node.js `22.23.5`** satisfies.
  - **Controlled Harbor Install-Only Verification (`2026-12-09`) — `PASS — Pi 1.8.0 installed inside Harbor container`:**
    - **Temporary Fixture Location (Cleaned Up):** `/tmp/trp2-harbor-pi-install-check/` (`task.toml` `schema_version = "1.4"`, minimal `FROM ubuntu:24.04` Dockerfile, non-actionable `instruction.md`, `tests/test.sh`, and `job.yaml` — zero files created in workspace).
    - **Pre-Execution Guard Verified:** `/home/black-hat/.local/bin/harbor run -c /tmp/trp2-harbor-pi-install-check/job.yaml --install-only --skip-credential-checks --print-config` exited `0`, confirming `install_only: true`, `skip_credential_checks: true`, `verifier.disable: true`, `agents[0]: { name: "pi", model_name: null, kwargs: { version: "1.8.0" }, mcp_servers: [], skills: [] }`, `user_agent: null`.
    - **Execution Command:** `/home/black-hat/.local/bin/harbor run -c /tmp/trp2-harbor-pi-install-check/job.yaml --install-only --skip-credential-checks --yes`
    - **Observed Result (`job.id: d9c4ac22-5241-4a35-a925-d54b37dbcb4c`, completed trial `task__4Ft6h5U`, `2026-12-09T12:37:21Z`–`12:39:34Z`):**
      - Built temporary Docker image `task__4ft6h5u__env-main:latest` (`117MB`, `ubuntu:24.04` base) and ran `apt-get update && apt-get install -y curl`.
      - Installed `nvm v0.40.2`, Node `22`, and **`@earendil-works/pi-coding-agent@1.8.0`** (`npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.8.0 && pi --version`), `Command outputs captured` (`agent_setup`: `124.08s`).
      - Final `result.json`: **`n_completed_trials: 1`**, **`n_errored_trials: 0`**, **`exception_info: null`**, **`agent_info: {"name": "pi", "version": "1.8.0", "model_info": null}`**, **`agent_execution: null`**, **`verifier: null`**.
      - *(Note on initial concurrent invocation `task__Ux3iGrH` at `15:35:49`: ran `curl` and `@earendil-works/pi-coding-agent@1.8.0` install commands, then exited `1` with `FileNotFoundError` on `task__Ux3iGrH/result.json` when concurrent `PID 18105` launched against the same `job_name: trp2-pi-install-check` at `12:37:21Z`; trial `task__4Ft6h5U` then completed with `0` errors.)*
    - **Cleanup & Host Isolation Verified:** Removed `/tmp/trp2-harbor-pi-install-check`; `docker ps -a` shows `0` containers; `docker images` retains only pre-existing `hello-world:latest` (`d773b3043ff1`); `command -v pi` returned `HOST_PI_ABSENT` on Ubuntu host.
- **Source-Inspected (Harbor Schema & Pi Adapter):**
  - Built-in Harbor Pi agent schema inspected.
  - Installed Harbor Pi adapter source inspected (`harbor/agents/installed/pi.py`, `harbor/trial/trial.py`): confirms `install_only: true` skips `_run()` and disables verification, while `_prepare()` installs Pi with `--ignore-scripts` and `version: "1.8.0"`.
  - **Compatibility Warning (`Source-inspected`):** Harbor's MCP adapter requires Pi **`>=0.84.1` and `<0.86.0`**. **Do not configure Harbor MCP integration with Pi `1.8.0`.**
- **Not Yet Tested / Still Blocked:**
  - **This `PASS` verifies installation only — it does NOT mean Pi routing, plugin loading in Harbor, model calls, or SWE-rebench evaluation have been tested.**
  - **No model call, provider connection, routing test, SWE-rebench run, or benchmark has been executed or succeeded.**
  - **No provider credentials have been configured.**
  - Mid-run `pi.setModel` / `model_select` next-call effect (`REQ-10`), Pi compaction & thinking-block behavior (`REQ-06`), Harbor plugin-load trace proof (`REQ-11`), and reasoning-effort cache preservation (`REQ-12`) remain **Not yet tested**.
- **Smallest Next Actions:**
  1. Keep Harbor MCP disabled when using `@earendil-works/pi-coding-agent@1.8.0` (avoiding the `>=0.84.1, <0.86.0` MCP version mismatch).
  2. Begin offline implementation of the Pi routing plugin, policy enforcer, economics estimator, and Node `node:test` unit suite per [docs/OFFLINE_IMPLEMENTATION_PLAN.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/OFFLINE_IMPLEMENTATION_PLAN.md), and verify model pool + `Prompt caching prices A/B` (`GAP-006`) + isolated container credentials before running `pi.setModel` and Harbor plugin-load tests (`REQ-10`, `REQ-11`).

---

### 5. Existing Workspace, Implementation Files & Provider Credentials — **`BLOCKED` / `PENDING`**
- **Observed Workspace State (Windows Host Inspection, 2026-12-09):**
  - `Has .git folder`: **`False`** (Git intentionally uninitialized).
  - Root contains `14` files (`.mcp.json`, `CLAIMS.md`, `DESIGN.md`, `FAILURES.md`, `HELDOUT.md`, `KNOWN_GAPS.md`, `MEMO.md`, `PLAYS.md`, `POLICY.md`, `PREDICTIONS.md`, `PROJECT_STATUS.md`, `README.md`, `REPLAY.md`, `RESULTS.md`) and `10` directories (`.vscode`, `docs`, `evaluation`, `interim`, `policy`, `receipts`, `runs`, `src`, `tests`, `traces`).
  - Implementation/evaluation counts: `src`: **`0`**, `policy`: **`0`**, `tests`: **`0`**, `runs`: **`0`**, `traces`: **`0`**, `receipts`: **`0`**, `evaluation`: **`0`**.
- **Provider Credentials & Benchmarks:**
  - **Zero provider credentials** configured in workspace or container environment.
  - **Zero benchmarks or SWE-rebench tasks** executed (`HELDOUT.md` awaiting Friday draw).
- **Outstanding Challenge & Interim Blockers Preserved:**
  - **Main Challenge (`GAP-004`–`GAP-010`, `GAP-015`):** Verified `Prompt caching prices A/B` & model pool (`GAP-006`); Engine #2 decision (`Jev` vs custom, `GAP-007`); concrete policy thresholds, ceilings, latency target, `/route` + off-switch UX (`GAP-008`); JSONL implementation (`src/telemetry/`); empirical `pi.setModel` + Harbor load traces (`REQ-10`, `REQ-11`); Friday code freeze & 20-task draw (`FIN-03`); `20:00` vs `21:00 UTC` deadline confirmation (`GAP-015`).
  - **Interim Sim Hours Gate:** World `software/habtamuararsie-copperline-agent-platform` (`v1.0.0`, `sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`) still `draft` (`head_hash: null`); `0/3` scenarios drafted/checked/admitted/played.

---

## Historical Baseline Preserved (Pre-Setup Windows Host Check — 2026-12-09 Early Session)

Prior to configuring WSL 2, Ubuntu 24.04 LTS, Docker Desktop, and Harbor, the initial read-only Windows host PowerShell audit recorded:
- **Host OS (`Registry` / `OSVersion`):** `EditionID: Professional`, `DisplayVersion: 26H2`, `CurrentBuildNumber: 26300` (`UBR: 9974`), `Version: 10.0.26300.0`.
- **Host Windows Node.js / npm:** `node --version` = **`v24.21.0`**, `npm.cmd --version` = **`11.19.0`** (`npm.ps1` blocked by PowerShell script policy).
- **Host Pre-Setup Absences (Now Superseded in Ubuntu/WSL2):** `docker` absent on Windows PATH (`Docker Desktop.exe` absent), `wsl.exe --status` reported WSL not installed, `harbor` and `uv` absent on Windows PATH, `python`/`pip`/`py` resolved only to inaccessible `WindowsApps` aliases, `@earendil-works/pi-coding-agent` absent (`npm.cmd list -g --depth=0` empty), `AvailablePhysicalMemory_GB` on Windows host was `1.08 GB` (later `0.61 GB`) of `15.43 GB` total, and `C:\` had `134.43 GB` free (`126 GB` after WSL/Docker setup). Note: PowerShell host reboot-pending registry flags (`CBS_RebootPending`, `WU_RebootRequired`, `PendingFileRenameOperations`) were `True` prior to setup and [docs/WSL_DOCKER_COMPATIBILITY_CHECK.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/WSL_DOCKER_COMPATIBILITY_CHECK.md) records the pre-setup Windows compatibility audit.
