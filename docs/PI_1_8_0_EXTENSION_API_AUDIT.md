# Pi 1.8.0 Extension API & Harbor 0.28.0 Compatibility Audit

**Audit Date:** 2026-12-09 (Updated with Increment 8A.1 source lifecycle & smoke verification)  
**Scope:** Strictly read-only inspection of `@earendil-works/pi-coding-agent@1.8.0` declarations, compiled JS, bundled docs/examples (extracted temporarily via `npm pack` under `/tmp/pi-1.8.0-audit` and removed afterward — zero global Pi installation on host) and Harbor `0.28.0` installed Python sources, plus temporary isolated no-credential smoke tests under `/tmp/trp2-8a1-smoke` (removed afterward).  
**Evidence Separation:** Source inspection **does not** prove live provider behavior, and no-credential smoke tests **do not** prove end-to-end LLM routing. Model switching on live HTTP requests, cross-provider cache retention (`REQ-12`), live compaction triggers, and live Docker container runs with real provider credentials remain **untested** (`REQ-10`, `REQ-11`, `REQ-12`).

---

## 1. Environment and Package Version Evidence

- **Host & Container Environment (from [docs/FINAL_ENVIRONMENT_READINESS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/FINAL_ENVIRONMENT_READINESS.md)):**
  - Ubuntu `24.04 LTS` under WSL 2 (`Ubuntu-24.04`), Node.js `22.23.5`, npm `11.19.0`, Python `3.12.3`, `uv` `0.13.13`, Docker Desktop `4.102.0` / Engine `29.10.1`, Harbor `0.28.0`.
- **Inspected Pi Package Metadata (`package.json`):**
  - `name`: `"@earendil-works/pi-coding-agent"`
  - `version`: `"1.8.0"`
  - `type`: `"module"`, `engines.node`: `">=22.19.0"` (satisfied by Ubuntu's `22.23.5`)
  - `bin.pi`: `"dist/bundle/cli.js"`, `main`: `"./dist/index.js"`, `types`: `"./dist/index.d.ts"`
  - `piConfig.configDir`: `".pi"`
- **Installed Harbor Package Inspected:**
  - `/home/black-hat/.local/share/uv/tools/harbor/lib/python3.12/site-packages/harbor/agents/installed/pi.py`
  - `/home/black-hat/.local/share/uv/tools/harbor/lib/python3.12/site-packages/harbor/agents/installed/base.py`
  - `/home/black-hat/.local/share/uv/tools/harbor/lib/python3.12/site-packages/harbor/agents/options.py`
  - `/home/black-hat/.local/share/uv/tools/harbor/lib/python3.12/site-packages/harbor/cli/jobs.py`
  - `/home/black-hat/.local/share/uv/tools/harbor/lib/python3.12/site-packages/harbor/models/trial/paths.py`
  - `/home/black-hat/.local/share/uv/tools/harbor/lib/python3.12/site-packages/harbor/environments/docker/compose_env.py`

---

## 2. Verified Pi 1.8.0 API Names and Exact Signatures

All signatures below are directly observed in `dist/core/extensions/types.d.ts`:

| API / Hook | Verified Signature & Payload | Return / Effect | Source Verification |
|---|---|---|---|
| **Extension entrypoint** | `export default function (pi: ExtensionAPI) => Promise<void> \| void` | Loaded via `jiti` (`loadExtensionModule`) | Verified (`dist/core/extensions/loader.js:555-564`, `examples/extensions/*.ts`) |
| **`pi.on(event, handler)`** | Typed overloads for session, agent, turn, context, provider, model, tool, and command events | Returns unsubscribe `() => void`; runs in load then registration order | Verified (`types.d.ts:1236-1277`, `docs/extensions.md:414`) |
| **`pi.setModel(model)`** | `setModel(model: Model<any>): Promise<boolean>` | Returns `false` if provider lacks auth; otherwise switches `agent.state.model`, appends `model_change`, resets thinking level via `_getThinkingLevelForModelSwitch(model)`, emits `model_select`, returns `true` | Verified (`types.d.ts:1356`, `agent-session.js:2149-2166, 2945-2950`) |
| **`pi.getThinkingLevel()`** / **`pi.setThinkingLevel(level)`** | `getThinkingLevel(): ThinkingLevel`; `setThinkingLevel(level: ThinkingLevel): void` | Clamps to model capabilities; updates current session thinking level; emits `thinking_level_select` if changed | Verified (`types.d.ts:1358-1363`, `agent-session.js:2249`) |
| **`pi.registerVirtualModel(...)`** | Registers `{ provider, id, thinkingLevels, contextWindow, maxTokens, route(request, ctx) => Promise<ModelRoute> }` | Built-in virtual routing hook observed in `examples/extensions/jev-router.ts`; routes per-request (separating `request.reason === "direct"` e.g. compaction) | Verified (`examples/extensions/jev-router.ts`, `model-runtime.js:51`) |
| **`model_select`** | `ModelSelectEvent`: `{ type: "model_select", model, previousModel: Model<any> \| undefined, source: "set" \| "cycle" \| "restore" }` | Notification only; does **not** fire on session restore (`read ctx.model` in `session_start`) | Verified (`types.d.ts:911-918, 1272`, `docs/extensions.md:933-950`) |
| **`thinking_level_select`** | `ThinkingLevelSelectEvent`: `{ type: "thinking_level_select", level, previousLevel }` | Notification only | Verified (`types.d.ts:920-924, 1273`) |
| **`before_agent_start`** | `BeforeAgentStartEvent`: `{ type: "before_agent_start", messageType: "user" \| "custom", prompt?, systemPrompt, systemPromptOptions }` | Fires before agent run begins on user prompt / triggered custom message | Verified (`types.d.ts:748-770, 1257`) |
| **`context` / `context_with_system`** | `ContextEvent`: `{ type: "context", messages: AgentMessage[] }` (`system` messages excluded & restored automatically) / `ContextWithSystemEvent` (includes `system`) | Chained transform; **must NOT rewrite history outside sub-tasks (`REQ-06`)** | Verified (`types.d.ts:697-716, 1250-1251`, `runner.js:1021-1033`) |
| **`before_provider_request`** | `BeforeProviderRequestEvent`: `{ type: "before_provider_request", payload: unknown }` | Runs after provider payload is built (`onPayload`); `undefined` keeps payload unchanged | Verified (`types.d.ts:718-721, 1253`, `runner.js:1081-1109`, `docs/extensions.md:864-881`) |
| **`after_provider_response`** / **`provider_stream_event`** | `{ status, headers }` / `{ provider, api, model, data }` | Notification-only (`after_provider_response` does not fire on SSE mid-stream errors or WebSocket transports) | Verified (`types.d.ts:735-747, 1255-1256`, `docs/extensions.md:883-911`) |
| **`turn_start` / `turn_end`** | `TurnStartEvent`: `{ turnIndex, timestamp }`; `TurnEndEvent`: `{ turnIndex, message, toolResults, messageEntryId, toolResultEntryIds, ...BoundaryState }` | `turn_end` can append entries and request continuation (`continue?: boolean`) | Verified (`types.d.ts:850-863, 1264-1265`, `docs/extensions.md:371`) |
| **`tool_execution_start` / `tool_execution_end`** | `{ toolCallId, toolName, args }`, `{ toolCallId, toolName, result, isError, durationMs?, parentToolCallId? }` | Tracks command/tool failure signals cleanly | Verified (`types.d.ts:881-910, 1269-1271`) |
| **`message_end`** | `{ type: "message_end", message: AgentMessage }` | Assistant `message.usage` carries `{ input, output, cacheRead, cacheWrite, reasoning, totalTokens, cost: { total } }` | Verified (`types.d.ts:876-879, 1268`, `pi.py:800-847`) |
| **`session_before_compact` / `session_compact` / `session_compact_failed`** | `SessionBeforeCompactEvent` (`reason: "manual" \| "threshold" \| "overflow"`, `preparation`, `willRetry`); `SessionCompactEvent` (`compactionEntry`, `fromExtension`, `reason`, `willRetry`) | Fires before/after compaction; `ctx.getContextUsage().tokens` becomes `null` right after compaction until next response | Verified (`types.d.ts:223, 626-660, 1243-1245`, `agent-session.js:2438-2462, 2727-2745`) |
| **`session_start` / `session_shutdown`** | `SessionShutdownEvent`: `{ type: "session_shutdown", reason: "quit" \| "reload" \| "new" \| "resume" \| "fork", targetSessionFile? }` | Cleanup / final receipt persistence | Verified (`types.d.ts:662-667, 1239, 1246`) |
| **`pi.registerCommand(name, opts)`** | `registerCommand(name: string, options: Omit<RegisteredCommand, "name" \| "sourceInfo">): void` (`handler(args, ctx)`) | Registered slash commands execute in `tui`/`rpc` and inside `session.prompt("/cmd ...")` when `expandPromptTemplates` is true | Verified (`types.d.ts:1281`, `agent-session.js:1727-1733`) |

### Async & Error Semantics (`dist/core/extensions/runner.js`)
- Event handlers in `runner.js` (e.g., lines `1024-1033, 1084-1107`) are awaited sequentially in load + registration order.
- Unhandled handler errors are caught by `runner.js` and routed to `this.emitError(...)` (`console.error` in print mode, `print-mode.js:98-100`), preventing an extension exception from crashing Pi.

---

## 3. Detailed Source References

- **Extension Types & API Surface:** `dist/core/extensions/types.d.ts` (L222–310 `ExtensionContext`; L625–747 session, compaction, provider hooks; L825–940 turn, message, tool, `model_select`; L1236–1420 `ExtensionAPI`).
- **Model Switching & Effort Reset:** `dist/core/agent-session.js` (L2133–2239 `_emitModelSelect`, `async setModel`, cycle; L2249 `setThinkingLevel`; L2298–2310 `_getThinkingLevelForModelSwitch`; L2945–2952 extension `setModel`/`setThinkingLevel` bindings).
- **Request Pipeline Ordering:** `docs/extensions.md` (L352–360 request hook order; L395–425 operations & composition; L864–960 `before_provider_request` & `model_select`; L1957–1969 `pi.setModel`), `dist/core/sdk.js` (L213–275 `streamFn`, `onPayload`, `cacheWarmer`).
- **Extension Discovery & Trust:** `dist/config.js` (L492–526 `getAgentDir`), `dist/core/resource-loader.js` (L365–530, L779–794), `dist/cli/project-trust.js` (L1–47), `dist/core/package-manager.js` (L2187, L2193).
- **Compaction & Context Transformation:** `docs/compaction.md` (L14–64), `dist/core/agent-session.js` (L2365–2462, L2656–2750), `dist/bundle/chunks/bedrock-converse-stream.js` (`function transformMessages`).

---

## 4. Model-Switch Lifecycle Findings (`pi.setModel`)

1. **Auth Failure Handling:** `agent-session.js:2945-2950` checks `this._modelRuntime.hasConfiguredAuth(model.provider)` and returns `false` if unavailable without throwing or corrupting the active session model.
2. **State Mutation:** When auth exists, `AgentSession.setModel` (`2149-2166`) immediately mutates `this.agent.state.model = model`, writes a `model_change` session entry, resets thinking level via `_getThinkingLevelForModelSwitch(model)`, and emits `model_select`.
3. **CRITICAL ORDERING RULE FOR EFFORT:** Because `setModel` calls `this.setThinkingLevel(this._getThinkingLevelForModelSwitch(model))` (`2164`), changing **both** model and effort requires **awaiting `pi.setModel(targetModel)` FIRST and calling `pi.setThinkingLevel(desiredEffort)` SECOND** (otherwise `setModel` overwrites any prior thinking level).
4. **Hook Timing Window (Source-Verified in 8A.1 — Runtime Container Test Still Mandatory per `REQ-10`):**
   - Look closely at `runLoop` and `streamAssistantResponse` in `dist/bundle/chunks/chunk-F5RK6SS3.js` plus `AgentSession._installAgentRequestProjection` (`agent-session.js:505-557`) and `_installAgentNextTurnRefresh` (`agent-session.js:606-637`):
     - `before_agent_start` runs once per `_startRun` (`agent-session.js:1514, 1574`) before `agent.prompt(messages)` starts `runLoop` (`runPromptMessages` reads `this._state.model` / `thinkingLevel`). Calling `pi.setModel` here selects the model for **Call 0**.
     - Inside `runLoop`, on continuation turns after Call 0 (`lastCompletedTurn` present), `prepareNextTurnWithContext` (`agent-session.js:611-637`) reads `this.agent.state.model` and `this.agent.state.thinkingLevel` into `config` before `turn_start`.
     - Before **every** individual LLM call (`user`, tool-result `continuation`, or `retry`), `runLoop` calls `config.prepareRequest` (`agent-session.js:507-557`), which updates `config = {...config, model: requestUpdate.model ?? config.model, reasoning: ...}` before entering `streamAssistantResponse(currentContext, config, ...)`.
     - **Correction from 8A (`context` is TOO LATE for the current request):** Inside `streamAssistantResponse`, `config` (`config.model`, `config.reasoning`) has **already** been passed by value before `config.transformContext` (`runner.emitContext` / `context`) runs (`sdk.js:277-282`), and immediately afterward `config.getApiKey(config.model.provider)` and `streamFunction(config.model, ...)` execute using `config.model`. Therefore calling `pi.setModel()` inside `context` or `before_provider_request` (`onPayload`, `sdk.js:224-229`) **cannot** switch the model/provider for the in-flight request (`context` only updates `agent.state.model` for the *next* turn's `prepareNextTurn` / `prepareRequest`; `before_provider_request` only alters wire `payload`).
     - Calling `await pi.setModel()` + `pi.setThinkingLevel()` inside **`tool_execution_end`** or **`turn_end`** updates `agent.state.model` / `thinkingLevel` before `runLoop` starts the next iteration (`prepareNextTurnWithContext` -> `prepareRequest` -> next `streamAssistantResponse` call inside the same prompt run!).
5. **Readback:** With `pi.setModel()`/`pi.setThinkingLevel()`, extensions read back `ctx.model` (`agent-session.js:2954`) and `pi.getThinkingLevel()` (`2951`); `setThinkingLevel` clamps to `getSupportedThinkingLevels(model)` (`2250-2255`). With `registerVirtualModel`, `ctx.model` remains the virtual selection while dispatched physical model/level are recorded per assistant response (`docs/virtual-models.md:20-23`).
6. **Per-LLM-Call Virtual Model Alternative (`pi.registerVirtualModel`):**
   - Verified in `agent-session.js:529-557`, `model-runtime.js:515-527`, `docs/virtual-models.md:1-114`, and `examples/extensions/jev-router.ts`.
   - `VirtualModelDefinition.route(request, ctx)` executes inside `prepareRequest` before **every** individual request (`reason: "user" | "continuation" | "retry" | "direct"`) AND triggers `_exceedsCompactionThreshold(route.model, projection)` **before** building `llmMessages`.
   - Trade-offs vs. `before_agent_start` + `tool_execution_end`/`turn_end`:
     - `registerVirtualModel.route()` handles Call 0, intra-turn tool continuations, retries, and `direct` compaction calls from a single pre-request hook without mutating user model selection, whereas `pi.setModel()` requires `before_agent_start` (Call 0) + `tool_execution_end`/`turn_end` (Call 1+) and keeps `REQ-10`'s direct `pi.setModel`/`model_select` semantics (`model_select` does not fire on virtual dispatches).
     - On missing auth / route error, `pi.setModel()` returns `false` leaving the active model intact (`agent-session.js:2945-2950`), whereas `VirtualModelDefinition.route()` returning missing-auth or virtual model or throwing causes that request to fail with an error response (`docs/virtual-models.md:86`, `agent-session.js:531-532`).
     - Also check Harbor launch flags: Harbor passes `--provider <p> --model <m>` (`pi.py:527`), so using a virtual model from Harbor would require specifying the virtual model via `--model` (or overriding it in `RoutedPiAgent` / `before_agent_start`).

---

## 4A. Exact Event Execution Order (Increment 8A.1 Source Trace)

Verified from `dist/core/agent-session.js` (`505-637, 977-1060, 1509-1616`), `dist/core/sdk.js` (`224-282`), `dist/core/extensions/runner.js` (`1021-1109`), and `dist/bundle/chunks/chunk-F5RK6SS3.js` (`runPromptMessages`, `runLoop`, `streamAssistantResponse`):

1. **`before_agent_start`** — Fires once per prompt run (`_prepareRun`, `agent-session.js:1574`), before `agent.prompt(messages)` starts `runLoop`. Does **not** re-fire after tool calls in the same run. *(Safe for Call 0 `pi.setModel` + `pi.setThinkingLevel`.)*
2. **Turn 1+ only — `prepareNextTurnWithContext` -> `turn_start`** — On subsequent loop iterations (`lastCompletedTurn` defined), runs threshold compaction if needed and snapshots `this.agent.state.model` & `this.agent.state.thinkingLevel` (`agent-session.js:611-637`), then emits `turn_start` (`chunk-F5RK6SS3.js`).
3. **Every LLM call — `prepareRequest`** (`agent-session.js:507-557`) — Rebuilds canonical projection and snapshots `this.agent.state.model` / `thinkingLevel`; if virtual, resolves `route(request, ctx)` (`docs/virtual-models.md:65-86`) and checks `_exceedsCompactionThreshold`. Updates `config.model` & `config.reasoning` for this request. *(Safe native pre-request router hook via `registerVirtualModel`.)*
4. **Inside `streamAssistantResponse(currentContext, config, ...)` (`chunk-F5RK6SS3.js`):**
   - `context` (`config.transformContext` -> `runner.emitContext` at `sdk.js:277-282`) -> `context_with_system`. *(Too late for `pi.setModel()` to affect the current `config.model`.)*
   - `convertToLlm` -> `config.getApiKey(config.model.provider)` -> `streamFunction(config.model, ...)`.
   - `before_provider_request` (`onPayload` -> `runner.emitBeforeProviderRequest` at `sdk.js:224-229`). *(Transforms payload only; cannot alter model/provider/auth.)*
   - Provider HTTP response headers/status -> `after_provider_response` (`onResponse` at `sdk.js:230-239`). *(Status + headers only, before body consumption; usage comes later on `message_end` / `turn_end`.)*
5. **If assistant emitted tool calls:** `executeToolCalls` -> **`tool_execution_end`** (`chunk-F5RK6SS3.js`, `agent-session.js:1049-1058`). *(Safe place to call `pi.setModel` + `pi.setThinkingLevel` for the immediately following continuation LLM call in Step 2/3.)*
6. **Turn boundary:** `finishTurn` -> **`turn_end`** (`agent-session.js:559-604, 990-995`, `chunk-F5RK6SS3.js`). *(Safe place to update `pi.setModel` + `pi.setThinkingLevel` for the next continuation call in Step 2/3; `event.message.usage` is populated here and on `message_end`.)*
   - Loop repeats from Step 2 whenever `hasMoreToolCalls` or queued steering/follow-up/continuation messages exist.

---

## 5. Context and Compaction Findings

- **Message & Block Representation (`dist/core/messages.js`, `transformMessages`):**
  - Pi keeps `user`, `assistant`, `toolResult`, plus internal agent messages (`bashExecution`, `compactionSummary`, `branchSummary`, `custom`).
  - Inside `assistant.content`, thinking blocks use `{ type: "thinking", thinking, thinkingSignature?, redacted? }`, ordinary text uses `{ type: "text", text }`, and tool calls use `{ type: "toolCall", id, name, arguments, thoughtSignature? }`.
- **Verified Cross-Model Thinking-Block Handling (`transformMessages` in `dist/bundle/chunks/bedrock-converse-stream.js`):**
  - Pi computes `isSameModel = assistantMsg.provider === model.provider && assistantMsg.api === model.api && assistantMsg.model === model.id`.
  - When `!isSameModel` (cross-model OR cross-provider switch):
    - `thinking` blocks evaluate to **`[]` (dropped)** — Pi does **not** forward foreign thinking blocks or synthesize replacement reasoning.
    - `text` blocks drop model-specific fields (`{ type: "text", text: block.text }`).
    - `toolCall` blocks delete `thoughtSignature` and normalize tool call IDs if required by target provider.
- **Compaction (`docs/compaction.md`, `agent-session.js:2365-2462, 2656-2750`):**
  - Triggered manually (`/compact`) or automatically (`threshold` / `overflow` retry). Emits `session_before_compact` -> `session_compact` (or `session_compact_failed`).
  - Rebuilds active context from summary + `firstKeptEntryId` onward; compaction summarization requests disable prompt-cache writes (`docs/compaction.md:23`), and `ctx.getContextUsage().tokens` resets to `null` (`types.d.ts:223`).
- **Extension Boundaries:** Extensions can observe messages/usage/compaction via `context`, `session_compact`, `message_end`, and `after_provider_response`, but our offline `src/context/tracker.mjs` must remain a **safety/validation & telemetry tracker** — it must **never** replace Pi's session manager or rewrite outgoing request prefixes outside fresh-context sub-tasks (`REQ-06`).

---

## 6. Slash-Command and Session Lifecycle Findings

- `pi.registerCommand("route", ...)` and single off-switch command (e.g. `pi.registerCommand("route-off", ...)`) are supported APIs (`types.d.ts:1281`) callable in TUI, RPC, and `prompt("/cmd", { expandPromptTemplates: true })` (`agent-session.js:1727-1733`).
- **Print-Mode Limitation Under Harbor:** Harbor always invokes `pi --print --mode json` (`harbor/agents/installed/pi.py:568`). In single-shot non-interactive Harbor evaluation runs, no interactive human types `/route` mid-task; therefore:
  - End-of-task receipt & final JSONL trace flush **must** hook `agent_end` / `session_shutdown` automatically (not wait for a human slash command).
  - `/route` and off-switch slash commands remain registered via `pi.registerCommand(...)` for interactive/RPC sessions and manual verification.
- Note on session replacement: if `session_shutdown` fires with reason `"reload" | "new" | "resume" | "fork"`, extensions reload cleanly and must re-bind state in `session_start`.

---

## 7. Harbor 0.28.0 Extension-Loading & Execution Findings

Inspected in `harbor/agents/installed/pi.py`, `options.py`, `cli/jobs.py`, `paths.py`, and `compose_env.py`:

1. **Launch Command (`pi.py:568-575`):**
   - Harbor executes: `pi --print --mode json --session-dir <environment_logs_dir>/pi/sessions [--continue] [--provider <p>] --model <m> [--extension <path> ...] [cli_flags]`.
2. **Stock `PiOptions` Restriction (`pi.py:94-125`, `options.py:53`):**
   - `PiOptions` inherits `ConfigDict(extra="forbid")` and exposes only `reasoning_effort`, `model_api`, `max_turns`, `max_output_tokens`, `context_window`, `version`, `skip_install`, `prompt_template_path`, `config`.
   - `pi.py:510-520` only emits `--extension` flags for `mcp_servers` (incompatible with Pi 1.8.0!) and `max_turns`. Custom `--agent-kwarg extension=...` is **rejected** by stock `pi.py`.
3. **`PI_CODING_AGENT_DIR` Override Gotcha (`pi.py:50, 496-508`):**
   - When `models_json is not None` (custom `base_url` proxy) or `mcp_servers` is non-empty, `pi.py` sets `PI_CODING_AGENT_DIR=/tmp/harbor-pi-agent` inline before `pi`.
   - When using standard providers (`anthropic/...`, `openai/...` without custom `base_url`), `use_isolated_config` is `False` so Pi uses default `$HOME/.pi/agent/` (or caller-supplied `--agent-env PI_CODING_AGENT_DIR=...`).
4. **Skills vs. Extensions (`pi.py:446-454`):**
   - `skills_dir` copies files into `$HOME/.agents/skills/` only — Pi's extension loader (`resource-loader.js`) does **not** load `.ts`/`.js` extensions from `$HOME/.agents/skills/`.
5. **Project Trust Gotcha in `--print` Mode (`dist/cli/project-trust.js:10-38`, `resource-loader.js:366-368`):**
   - Project-local `<cwd>/.pi/extensions/` is blocked when workspace is untrusted (and non-interactive `--print` mode cannot answer trust prompts). Global user extensions under `$PI_CODING_AGENT_DIR/extensions/` (`~/.pi/agent/extensions/`) and explicit `--extension <path>` flags bypass project-trust gating and always load.
6. **Container Log & Trace Persistence (`paths.py:40`, `pi.py:541-542, 586-597`):**
   - Inside containers, `EnvironmentPaths.agent_dir` = `/logs/agent` (host-mounted to `trial_paths.agent_dir`). Pi writes `pi.txt` and `pi/sessions/*.jsonl` under `/logs/agent`. Any plugin traces/receipts written under `/logs/agent/traces/` and `/logs/agent/receipts/` (configurable via env vars such as `TRP2_TRACE_DIR` / `TRP2_RECEIPT_DIR`) persist directly to host trial outputs.
7. **Harbor MCP Version Incompatibility Reconfirmed (`pi.py:58-59, 228-242`):**
   - `_PI_MCP_ADAPTER_PI_VERSIONS = SpecifierSet(">=0.84.1,<0.86.0")`; Harbor explicitly raises `ValueError` if `mcp_servers` is combined with Pi `1.8.0`. Keep `mcp_servers` empty.

### Smallest Safe Harbor Loading Path (Zero Modifications to Installed Harbor — Verified in 8A.1)
- **Verified Wrapper Contract (`utils/import_path.py:1-42`, `agents/factory.py:137-169`, `agents/base.py:92-191`, `cli/jobs.py:622-631`, `trial/trial.py:818-885, 1378-1386, 2110-2135`):**
  - **Import-path format:** `module.path:ClassName`. `AgentFactory.get_agent_class_from_config` loads custom agents either via `AgentConfig.import_path` (`--agent-import-path module.path:ClassName`, marked deprecated in `cli/jobs.py:625-630`) OR via `AgentConfig.name` containing `:` (`--agent module.path:ClassName`). Passing `--agent pi` alongside `--agent-import-path` causes `--agent` to override (`jobs.py:1676-1679`), so omit `--agent pi` when loading `RoutedPiAgent`.
  - **Subclassing `Pi`:** A repository subclass `RoutedPiAgent(Pi)` (under `evaluation/`) cleanly inherits `PiOptions` (`ConfigDict(extra="forbid")`), `capabilities`, `MODEL_CONNECTION`, `install()`, and `populate_context_post_run()`. It overrides `name()` (e.g., `"routed-pi"`), uploads the extension & offline router files into `_REMOTE_PI_CONFIG_DIR` (`/tmp/harbor-pi-agent`) using `self._ensure_config_dir(environment)` + `self._upload_config_text(...)` / `environment.upload_dir(...)` inside `run()`, exposes `--extension /tmp/harbor-pi-agent/...` via `build_cli_flags()`, and delegates to `await super().run(instruction, environment, context)`.
  - **Same-process execution & log persistence:** `pi --print --mode json ... --extension ...` executes inside the container with extension loading in the Pi Node process, and `Trial` bind-mounts/downloads `self.agent_env_paths.agent_dir` (`/logs/agent`) back to `trial_paths.agent_dir` on the host (`trial.py:818-859, 2117-2121`).
- **Zero-subclass fallback (stock `--agent pi`, standard provider env vars only):**
  Bake or mount the extension under `~/.pi/agent/extensions/routed-harness/` in the task/agent container environment (works only when `use_isolated_config` is `False` and `PI_CODING_AGENT_DIR` is not overwritten).

---

## 8. Compatibility Matrix: Existing `src/` Modules -> Verified Pi 1.8.0 Hooks

| Existing Offline Module | Role in Plugin | Verified Pi 1.8.0 Hook / API Target | Lifecycle / Integration Notes |
|---|---|---|---|
| `src/engines/` + `src/policy/` + `src/economics/` + `src/routing/router.mjs` | Compute advisory decision -> economics -> independent policy check -> `SWITCH_MODEL` / `CHANGE_EFFORT` / `STAY` / `DENY_SWITCH` | `before_agent_start` (Call 0) + `tool_execution_end`/`turn_end` (Call 1+) with `pi.setModel`, `pi.setThinkingLevel`; OR `pi.registerVirtualModel` (`prepareRequest`) | Do **not** use `context` / `before_provider_request` for current-call switching; apply `setModel` **before** `setThinkingLevel`; resolve target `Model<any>` via `ctx.modelRegistry` |
| `src/routing/signals.mjs` | Track failed commands, failing tests, repeated region edits, clean turns | `tool_execution_end` (`toolName`, `isError`, args), `turn_end`, `message_end` | Map tool failures/test commands strictly from runtime tool events, never prompt text |
| `src/context/tracker.mjs` | Track context generations, compaction resets, dropped thinking count, sub-task purity | `session_start`, `session_compact`, `model_select`, `context` (read-only accounting on ordinary turns — no rewrite!), `agent_end` | Never overwrite Pi's message manager outside isolated sub-tasks |
| `src/telemetry/trace-writer.mjs` | Append `routing_decision`, post-call `actual_usage`, and `routing_control` JSONL lines | Decision hooks (`turn_start`/`turn_end`/`before_agent_start`), `message_end` (`message.usage`: `input`, `cacheRead`, `cacheWrite`, `output`, `reasoning`, `cost.total`), control handlers | Write to `/logs/agent/traces/<runId>.jsonl` under Harbor |
| `src/commands/route-command.mjs` & `control.mjs` | Plain-word `/route`, off-switch pinning, untrusted isolation | `pi.registerCommand("route", ...)`, `pi.registerCommand("route-off", ...)` (and `before_agent_start` guard) | Works interactively/RPC/programmatically; print-mode batches rely on trace + automatic receipt |
| `src/commands/receipt.mjs` | Deterministic end-of-task receipt & Config A estimate | `agent_settled` / `agent_end` / `session_shutdown` | Flush receipt file cleanly to `/logs/agent/receipts/` |
| Fresh-context sub-tasks (`createSubtaskContext`) | Isolated written-spec sub-task execution | Pi sub-agent spawn via isolated `createAgentSession` / subprocess (`pi --no-session` / `examples/extensions/subagent/`) | Needs isolated spike test under `REQ-05` before Harbor benchmarks |

---

## 9. Unsupported or Uncertain APIs / Constraints

1. **Exact Timing Proof for `pi.setModel` Next-Call Cutover (`REQ-10` — Runtime-Untested):** Source-verified that `before_agent_start` applies to Call 0 and `tool_execution_end`/`turn_end` apply to Call 1+ (while `context` & `before_provider_request` are too late for the active `streamAssistantResponse` request, and `registerVirtualModel` runs inside `prepareRequest` before every request). Live HTTP switching across `pi.setModel` vs `registerVirtualModel` with real requests has **not** been executed yet.
2. **Harbor Subprocess Sub-Tasks:** No built-in `pi.spawnSubtask` API exists in `ExtensionAPI`; fresh-context sub-tasks require either an isolated SDK `createAgentSession` call or child `pi --print` subprocess (modeled in `examples/extensions/subagent/`), passing only the written spec (`REQ-05`).
3. **Stock Harbor `PiOptions` Extension Flag (`pi.py:94-125`):** Built-in `name: pi` does not expose `--extension` as an option kwarg (`ConfigDict(extra="forbid")`), requiring either our thin `RoutedPiAgent(Pi)` subclass via Harbor `--agent-import-path` or container-side `~/.pi/agent/extensions/` installation.
4. **Harbor `pi-mcp-adapter` Conflict (`pi.py:58-59`):** Cannot be enabled alongside `@earendil-works/pi-coding-agent@1.8.0`.
5. **Multi-Provider Effort-Change Cache Retention (`REQ-12`):** Whether changing thinking effort via `pi.setThinkingLevel` invalidates prompt caches on real Anthropic/OpenAI endpoints remains empirically unverified (`GAP-006`).

---

## 10. Minimal Proposed Plugin Architecture (`src/plugin/` — Planned Next Increment)

- **`src/plugin/index.mjs`** (thin adapter exported for Pi's `jiti` loader):
  - Instantiates shared coordinator, routing control, trace writer (`/logs/agent/traces` or `$TRP2_TRACE_DIR`), and receipt accumulator per session (`session_start`).
  - Hooks `before_agent_start` / `turn_end` -> runs `coordinator.decide(...)` -> if `SWITCH_MODEL`, resolves target via `ctx.modelRegistry.find(provider, model)` and runs `await pi.setModel(target)` followed by `pi.setThinkingLevel(effort)` (preserving `active` on `false` return); if `CHANGE_EFFORT`, runs `pi.setThinkingLevel(effort)`.
  - Hooks `session_compact` -> calls `coordinator.contextTracker.recordCompaction(...)` so economics sees cache invalidation.
  - Hooks `tool_execution_end` -> updates `coordinator.signalTracker` strictly from observed command/tool failures/successes.
  - Hooks `message_end` -> maps Pi's `message.usage` (`input`, `cacheRead`, `cacheWrite`, `output`, `reasoning`, `cost.total`) -> `traceWriter.appendActualUsage(...)` linked to latest `decisionId` (explicitly `"unavailable"` if usage omitted).
  - Hooks `before_provider_request` -> **read-only observation only** (no silent prefix rewriting outside sub-tasks!).
  - Registers `/route` and `/route-off` via `pi.registerCommand`, and writes the task receipt on `agent_end` / `session_shutdown`.
- **Harbor thin runner adapter (`evaluation/harbor_routed_pi.py`):** Minimal `Pi` subclass loaded via `--agent-import-path` uploading/pointing `--extension` cleanly at the plugin bundle and exporting traces from `/logs/agent/traces`.

---

## 11. Increment 8A.1 Smoke Test Results (2026-12-09 — Zero Credentials, Zero Model Calls)

Temporary isolated tests ran under `/tmp/trp2-8a1-smoke` inside WSL `Ubuntu-24.04` against installed Harbor `0.28.0` and bundled `@earendil-works/pi-coding-agent@1.8.0` (`dist/bundle/index.js`), with all temporary directories deleted immediately afterward (`CLEANUP_LEFTOVER: []`):

1. **Harbor `RoutedPiAgent(Pi)` Wrapper Smoke Test — PASSED (Mock Environment):**
   - `AgentFactory.get_agent_class_from_config` resolved both `AgentConfig(import_path="routed_pi_smoke:RoutedPiAgent")` and `AgentConfig(name="routed_pi_smoke:RoutedPiAgent")` to `RoutedPiAgent` (`issubclass(RoutedPiAgent, Pi) == True`, `capabilities.atif == True`).
   - Running `agent.run(...)` against a dummy in-memory `BaseEnvironment` uploaded `/tmp/harbor-pi-agent/routed-smoke.mjs` via `_ensure_config_dir` + `_upload_config_text` and invoked `pi --print --mode json --session-dir /logs/agent/pi/sessions ... --extension /tmp/harbor-pi-agent/routed-smoke.mjs` writing to `/logs/agent/pi.txt`.
2. **Pi `1.8.0` Extension & Virtual-Model Registration Smoke Test — PASSED (`extensionFactories`) / PARTIAL (`jiti` path):**
   - Running Pi `1.8.0`'s real `DefaultResourceLoader` (`extensionFactories`), `ModelRuntime.create({ modelsPath: null })`, `ModelRegistry`, and `ExtensionRunner` cleanly loaded the smoke extension (`VERSION: "1.8.0"`, `errors: []`, `loadedCount: 1`), confirmed `runner.hasHandlers(...) == true` for `before_agent_start`, `context`, `before_provider_request`, `after_provider_response`, `tool_execution_end`, `turn_end`, `session_compact`, and `model_select`, registered `/route` (`commands: ["route"]`), registered `router-smoke/auto` via `registerVirtualModel`, and passed `emitBeforeProviderRequest`.
   - **Honest scope limit:** Passing a filesystem extension via `additionalExtensionPaths` (`--extension <file>`) against the bare `npm pack` extract failed with `Cannot find module 'jiti'` because `node_modules` dependencies are not present in a bare unpacked tarball (whereas Harbor's `Pi.install` runs `npm install -g @earendil-works/pi-coding-agent@1.8.0` inside Docker). File-path `jiti` loading inside Harbor's container therefore remains source-verified + unexecuted.

---

## 12. Runtime Tests Still Required After Implementing `src/plugin/`

1. **`REQ-10` Controlled Container Verification:** Run Pi `1.8.0` inside Docker with isolated test credentials and verify empirically (and log) `pi.setModel(target)` + `pi.setThinkingLevel(effort)` in `before_agent_start` (Call 0) and `tool_execution_end` / `turn_end` (Call 1+) vs `registerVirtualModel.route()` switching the model on the **very next LLM HTTP request**, and verify foreign thinking blocks are excluded across the switch.
2. **Compaction Event Verification:** Trigger real Pi compaction inside a container test and verify `session_compact` fires cleanly and resets `contextTracker.prefixAssumptionValid` and economics cache warmth.
3. **`REQ-11` Harbor Plugin-Load Proof:** Execute one minimal Harbor `0.28.0` task trial loading the plugin via `RoutedPiAgent` / `--extension` (exercising real `jiti` extension loading in-container) and verify both `pi` telemetry and `/logs/agent/traces/<runId>.jsonl` appear in host trial logs.
4. **`REQ-12` Effort-Change Cache Check:** Inspect real provider responses / usage (`cacheRead` vs `cacheWrite`) when changing reasoning effort on the same model across configured providers (`GAP-006`).
