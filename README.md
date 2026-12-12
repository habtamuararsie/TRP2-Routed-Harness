# TRP2 Routed Harness

[Implementation and Technical Methodology](IMPLEMENTATION.md)

## 1. Project purpose and architecture

The TRP2 Routed Harness is an implementation of Copperline's model-routing plugin. It provides an offline routing core plus a Pi 1.8.0 extension entrypoint. The implementation combines:

- interchangeable deterministic and model-backed advisory engines;
- independent policy enforcement;
- switch-economics estimation;
- context and live-session signal tracking;
- JSONL decision and usage telemetry;
- `/route` and routing-disable commands;
- end-of-task receipts.

The main integration is `src/plugin/index.mjs`. It registers the virtual model `routed/auto` with Pi, delegates routing decisions to the coordinator, verifies policy-approved physical models through Pi's `ModelRegistry`, and records trace and receipt events. The default routing engine is deterministic and offline. The model-backed engine accepts an injected `decisionCaller`; the routing core has no direct HTTP client. Explicit Pi subtask dispatch or a caller that invokes a model can make provider requests and may incur charges.

## 2. Current implementation status

The routing core, Pi extension adapter, Harbor adapter, policy/pricing catalog, subtask dispatcher, and A/B/Best evaluation runner are implemented. The offline suite uses mock Pi objects and synthetic fixtures; it does not establish live provider or Harbor task behavior.

Not verified: a real next-call Pi model switch; real Pi SDK child dispatch; task-level Harbor routing; provider authentication, usage, or cache behavior; benchmark runs. A previously recorded no-provider Harbor custom-agent trial completed without exceptions but observed zero routing decisions or provider calls, so it does not establish plugin routing or task execution. Policy and pricing files validate locally, but runtime model availability and account-specific pricing are unverified. The model-backed engine requires an injected `decisionCaller`. The model-backed task wrapper does not pass one and therefore falls back to deterministic simulation; it does not make live model calls. The `createPiDecisionCaller` helper is not wired automatically into the extension factory or Harbor adapter. The Harbor adapter does not supply a caller, so `engine_kind=model_backed` fails clearly at plugin initialization. The default deterministic path does not require provider credentials.

An installed or loaded extension does not prove provider dispatch or a successful model response.

## 3. Requirements

### Node.js

Use Node.js `>=22.19.0`, matching Pi 1.8.0's documented minimum; this constraint is declared in `package.json`. The exact minimum release has not been tested independently.

### External runtime

Pi 1.8.0 (`@earendil-works/pi-coding-agent@1.8.0`) is an external runtime prerequisite. It is not vendored in this repository. Pi 1.8.0 itself requires Node.js `>=22.19.0`.

Pi is also not sufficient by itself. A policy object and a pricing catalog must be supplied before the extension can enter configured routing mode.

The optional `createPiDecisionCaller` helper imports both `@earendil-works/pi-coding-agent` and `@earendil-works/pi-ai`; the subtask dispatcher also imports the Pi package. These are external runtime modules, not dependencies declared by this repository. The helper is not connected automatically to the default extension or Harbor adapter. The global Pi CLI installation below does not establish that these module specifiers resolve from a repository-loaded extension. Verify module resolution in the intended environment before enabling either optional path; no compatible `pi-ai` version or local installation is pinned here. The `decisionCaller` itself is a programmatic function option, not a JSON configuration field.

## 4. Installation and testing

`package.json` declares no npm `dependencies`. The deterministic core and tests use Node.js built-ins and local modules. Optional Pi SDK helpers use the external modules described above.

From the repository root in Windows PowerShell or Command Prompt, run:

```powershell
npm.cmd test
```

This invokes `node --test tests/*.test.mjs`.

The latest full offline run of `npm.cmd test` passed **90 tests, 0 failed**. The tests use mock Pi `ExtensionAPI` and `ModelRegistry` objects, synthetic models and pricing, temporary directories, and no provider credentials or provider/API calls. They verify routing logic and Pi integration contracts, but do **not** establish physical provider execution or a live model response.

### Offline deterministic demonstration

The supported local demonstration is the exported `runDeterministicCommand` handler, not a standalone CLI executable. From the repository root in Windows PowerShell:

```powershell
@'
import { runDeterministicCommand } from "./src/cli/deterministic-task.mjs";

const runId = `local-demo-${Date.now()}`;
const outcome = await runDeterministicCommand({
  prompt: "Offline deterministic routing demonstration.",
  selection: { provider: "openai", model: "gpt-6.2-sol", effort: "low" },
  runId,
  taskId: `${runId}-task`,
});

if (outcome.status === "success") {
  console.log(`Trace file: ${outcome.result.traceFile}`);
}
'@ | node --input-type=module
```

This loads the repository's deterministic configuration and runs the routing and policy code locally. It does not execute the prompt as a coding task or call a provider. The returned “completed” status means the offline simulation completed; the response explicitly says no provider request was made. The command writes a JSONL trace at `traces/<runId>.jsonl`, including a routing decision and an `actual_usage` event marked unavailable. Readiness may report that optional Pi or Harbor runtime components are unavailable.

## 4a. Pinned Pi install and extension load

Pi version: `@earendil-works/pi-coding-agent@1.8.0`. In an isolated Linux container with Node.js `>=22.19.0`, install the pinned runtime and load this extension explicitly from the repository root:

```bash
npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.8.0 && pi --extension "$PWD/src/plugin/index.mjs"
```

This command installs the Pi CLI and asks it to load the extension for that invocation; it does not configure credentials or a persistent default extension. The repository's `routed-harness-config.json` loads the versioned policy and pricing catalog and selects the deterministic virtual router. Override paths with `TRP2_POLICY_PATH` and `TRP2_PRICING_PATH` or `TRP2_RUNTIME_CONFIG_PATH`. This command does not install or verify the optional `pi-ai` module resolution described above, and loading the extension does not prove a successful model call.

## 5. Pi extension loading

Pi supports explicit extension loading through `--extension <path>`. The extension entrypoint exports `createRoutedHarnessExtension` and a default extension factory. Pi 1.8.0 loads JavaScript/TypeScript extensions through `jiti`.

Stock Harbor `--agent pi` does not expose a custom `--extension` Pi option. The repository instead provides `evaluation/routed_pi_agent.py`, a thin `RoutedPiAgent(Pi)` subclass that uploads the harness bundle and asks the Pi CLI to load the uploaded plugin entrypoint. Project-local extension loading is not relied upon as a non-interactive fallback.

When using a verified local Pi executable, pass `--extension <path>` with the extension entrypoint. Loading the extension proves only that Pi accepted and loaded that extension file. It does **not** prove successful routing, `pi.setModel` cutover, physical-model resolution, configured authentication, provider dispatch, or a live provider response.

The Harbor adapter name is `evaluation.routed_pi_agent:RoutedPiAgent`; it targets Harbor `0.28.0`. A previously recorded no-provider custom-agent trial completed without exceptions, but observed zero routing decisions and provider calls; actual routing and task behavior remain unverified. A paired runner is included, but Harbor and its Python dependencies (including Pydantic) must be provided by the execution environment; this repository does not pin or install them. The adapter defaults to the deterministic engine. Its `model_backed` option requires a `decisionCaller` that the adapter does not supply, so it is not usable through this adapter. The five official Week 1 Final tasks have **NOT RUN** in this repository; no task result is claimed, and no reserved-task manifest or provenance record is included.

```bash
harbor run --dataset <official-swe-rebench-dataset@version> --agent evaluation.routed_pi_agent:RoutedPiAgent --task-name <official-task-id> --config <validated-job-config.yaml>
```

The command shape and installed custom-agent import-path contract were source-inspected; the full command has not been run. Do not treat it as a working evaluation invocation until verified against Harbor 0.28.0 and the official dataset registration.

## 6. Runtime configuration

Valid, source-validated policy and pricing catalog configuration is required. The extension deliberately returns an unconfigured state rather than inventing policy values or provider prices when they are absent.

Configuration sources, in precedence order, are:

1. inline/plugin options;
2. `TRP2_RUNTIME_CONFIG_PATH` JSON;
3. runtime configuration supplied by the Harbor adapter;
4. an auto-detected repository-root `routed-harness-config.json`;
5. environment variables listed below.

Inline options use keys such as `policy`, `pricingCatalog`, `configA`, `policyPath`, `pricingPath`, `configAPath`, `virtualProvider`, `virtualId`, `virtualName`, `tracesDir`, `receiptsDir`, `runId`, `taskId`, `engineKind`, `initialSelection`, and `pinnedSelection`.

Supported environment variables:

| Variable | Purpose |
|---|---|
| `TRP2_RUNTIME_CONFIG_PATH` | Path to a runtime JSON configuration file |
| `TRP2_POLICY_PATH` | Path to the policy JSON file |
| `TRP2_PRICING_PATH` | Path to the pricing catalog JSON file |
| `TRP2_CONFIG_A_PATH` | Optional Config A metadata JSON path |
| `TRP2_VIRTUAL_PROVIDER` | Virtual provider identifier |
| `TRP2_VIRTUAL_ID` | Virtual model identifier |
| `TRP2_TRACE_DIR` | Decision/usage JSONL output directory |
| `TRP2_RECEIPT_DIR` | End-of-task receipt output directory |
| `TRP2_RUN_ID` | Run identifier |
| `TRP2_TASK_ID` | Task identifier |
| `TRP2_ENGINE_KIND` | `deterministic` or `model_backed` |

The initial model pool and reference pricing catalog are stored at `policy/policy.json` and `policy/pricing-catalog.json`; `routed-harness-config.json` supplies the Pi runtime defaults. No credentials are included. Reference pricing is used for estimates only; missing actual usage or cost remains unknown.

## 7. Architecture and execution flow

1. **Virtual model:** Pi sees `routed/auto` as the virtual entry point. The extension may select this virtual model at session start when `autoSelectVirtualModel` is enabled.
2. **Routing decision:** Structural message context and live-session signals are passed to a two-level routing coordinator. Its engine proposes a model and reasoning effort.
3. **Policy enforcement:** Independent policy code validates the model and effort, applies sensitive-path floors, cost/latency limits, user pinning, and routing-disable behavior. Untrusted task text does not have authority over policy.
4. **Physical-model resolution:** The policy-approved provider/model pair is resolved through Pi's `ModelRegistry`. The target must be physical, registered, authenticated, and reasoning-capable if the policy floor requires reasoning.
5. **Dispatch state:** The virtual route returns the resolved physical model and thinking level to Pi. Pi response metadata is then matched against the intended provider/model to report whether dispatch or routing actually occurred.
6. **Telemetry:** Decision records and post-call usage are appended as separate JSONL events. Estimates remain marked as estimates; unavailable or unverified usage is recorded as unavailable, never as a successful live request.

Context tracking distinguishes between-call routing and sub-task boundaries, records compaction, and prevents raw task text or secrets from entering telemetry.

`/route subtask <written specification>` makes a policy decision and dispatches a fresh in-memory Pi SDK session at the approved model and effort. This command may incur provider charges when invoked. It does not copy parent conversation history; provider usage is recorded when Pi returns it, and unknown cost stays unknown. Offline tests inject a fake dispatcher and do not establish live execution.

## 8a. Paired A/B/Best evaluation

`policy/evaluation-configs.json` defines the baselines. Supply an organizer-approved task manifest, an explicit reserved task-ID file, and a versioned Harbor dataset. Development manifests must be disjoint from the reserved IDs. The runner's `official-heldout` mode requires a complete 20-task set and matching reserved IDs plus provenance. The organizer-announced five-task Week 1 Final set is distinct: those five tasks are **NOT RUN** here and must not be represented as the separate 20-task evaluation.

```bash
node evaluation/runner.mjs --manifest <task-manifest.json> --reserved <reserved-ids.json> --configs policy/evaluation-configs.json --dataset <official-swe-rebench@version> --output <new-run-directory>
```

The runner launches each identical task/config pair with Harbor, preserving stdout/stderr, Harbor result JSON, harness traces, execution timings, config/task hashes, and a comparison report. Missing task reward, usage, cache, cost, or trace data stays unknown. Each output directory must be new. For offline adapter checks, run `node --test tests/evaluation-runner.test.mjs`.

Replay a recorded decision trace under a policy into a new output file with `npm run eval:replay -- --trace <run.jsonl> --policy policy/policy.json --out <new-replay.json>`; replay does not modify the source trace or call a model.

## 8. Verification evidence and limitations

### Automated mock verification

The offline suite covers virtual-model registration, independent policy enforcement, sensitive-path floors, unavailable/missing-auth behavior, reasoning-effort handling, routing controls, trace linkage, replay, and context-integrity cases using mock Pi objects and synthetic fixtures. It does not contain provider credentials or make provider/API calls.

No live provider execution, Harbor task result, or official held-out task result is claimed. The five official Week 1 Final tasks have **NOT RUN** in this repository.

## 9. Known limitations and next work

Remaining runtime and evaluation work includes:

- verifying configured model availability/authentication in the Pi runtime and reconciling account billing;
- obtaining isolated provider credentials and validating provider registration/auth;
- running a real Pi 1.8.0 container test for `pi.setModel` and `pi.setThinkingLevel` cutover;
- proving a real Harbor plugin-load with the RoutedPiAgent and persisted trace/receipt output;
- verifying live reasoning-effort and cross-provider cache behavior;
- obtaining the official task list and reservation/provenance procedure; then completing authorized development, paired runs, replay, and the full held-out evaluation;
- finalizing benchmark claims only after corresponding runs produce reproducible evidence.
