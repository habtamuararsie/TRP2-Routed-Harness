# Interim Original Evidence Verification — Provenance & Hash Audit

**Verification Date:** 2026-12-10  
**Workspace:** `C:\Users\habta\OneDrive\Documents\GitHub\TRP2-Routed-Harness`  
**Audit Method:** Read-only cryptographic hashing (`SHA-256`), ZIP-to-disk byte comparison, Antigravity session transcript inspection (`transcript_full.jsonl`), and cross-check against official challenge requirements ([TRP.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP.pdf), [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf)).  
**Baseline Submission Cutoffs:** Interim due Wednesday `2026-12-09T20:00:00Z` ([TRP.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP.pdf) p. 7) / `21:00:00Z` ([Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) p. 13) / `11:00 PM` local assignment prompt.

---

## 1. Six-Component `world.v2` Payload & `b5fc4693...` Verification

### Verified Source Record
- **Original Location in Logs:** [transcript_full.jsonl](file:///C:/Users/habta/.gemini/antigravity/brain/d624398b-337b-48ac-84ae-7c71c554951d/.system_generated/logs/transcript_full.jsonl) lines `646–661` (`step_index 645–660`, created `2026-12-09T06:19:41Z`–`2026-12-09T06:32:55Z`).
- **World ID & Version:** `software/habtamuararsie-copperline-agent-platform`, `version: "1.0.0"`, `domain: "software"`, `stored_as: "world.v2"`, `title: "Copperline Agent Platform"`.
- **Context Field (L649):** `{"location": "Toronto, Canada", "org": "Copperline", "summary": "Copperline (~220 engineers) uses the Pi coding agent with a routing plugin across payments, settlement, authentication, and CI tasks."}`
- **Components (`6`):**
  1. `task-runner` (`software/task-runner@1.0.0`, `"Sub-task runners"`) — pinned node hash `sha256:5b93802f1c4cbc0e9c71af32917fcc6fd895910d4ad644ac0574edce0ee06281`
  2. `model-router` (`software/model-router@1.0.0`, `"Model router"`, `props: {"floor_paths": ["review", "plan", "payments", "settlement", "auth"]}`) — pinned node hash `sha256:b208f988dded029c40b7aa2f7f9698b40005b4e6eb585846c3c0f9f36b24128a`
  3. `llm-provider` (`software/llm-provider@1.0.0`, `"LLM provider API"`) — pinned node hash `sha256:e9b233d6e504ac8b2f6300a3ea6902e80cf2fdcb3a69050cb0f48865286779a4`
  4. `usage-meter` (`software/usage-meter@1.0.0`, `"Cost and usage meter"`) — pinned node hash `sha256:8f73fe6ce3fd0143b2a09771f94e750a503f105b5e1f0a122870b8d24a1e6551`
  5. `audit-log` (`builtin/audit_log@1`, `"Audit log"`, `ports: [{"direction": "in", "id": "in"}]`) — pinned node hash `sha256:f71f68234dcdfda73352d112c33386ae6529d987d1d7410fc2a6ec060832200a`
  6. `telemetry-store` (`builtin/object_store@1`, `"Telemetry and trace store"`, `role: "plain"`, `ports: [{"direction": "in", "id": "in"}]`, `card: {"owner": "Internal Developer Platform", "purpose": "Stores raw provider usage records, gateway traces, and task receipts for routing investigations."}`) — pinned node hash `sha256:ff0a9fa58294ecfd0db65174dd23a48e0bc379de99a0403288e803e4df358582`
- **Connectors (`7`):** `c-tasks`, `c-results`, `c-llm-req`, `c-llm-resp`, `c-usage`, `c-alerts-audit`, `c-usage-store`.

### SHA-256 Verification (`b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`)
- **Platform Digest Verification (`MATCH`):** All four Swan server responses on `2026-12-09T06:24Z–06:32Z` bind this exact payload to `sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`:
  1. `world_validate` response (`L648`): `"ok": true, "storable": true, "issues": [], "world_hash": "sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74"`
  2. `world_save_draft` response (`L651`): `"created": true, "stored_as": "world.v2", "hash": "sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74"`
  3. `content_versions` responses (`L653`, `L660`): records `created_at: "2026-12-09T06:25:06.949242+00:00"`, `state: "draft"`, `head_hash: null`
  4. `world_graph` responses (`L654`, `L661`): returns compiled `world.v2` graph under `"world_hash": "sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74"`
- **Raw Request Bytes Distinction:** Hashing the raw compressed JSON of `Arguments.world` from `L649` client-side produces `dee3addd5e737e9816308a191886fd22de389be6b8faa927a3b4f716230677de`. That differs because Swan computes `world_hash` server-side from its compiled/normalized `world.v2` graph and pinned component hashes rather than from the uncompiled client JSON string. Therefore `b5fc4693...` is verified by **contemporaneous Swan `world_validate` / `world_save_draft` / `world_graph` receipts**, not by local byte hashing alone.

---

## 2. World History & Sim Hours MCP Log Inspection

From a full scan of all `swan-author` calls in [transcript_full.jsonl](file:///C:/Users/habta/.gemini/antigravity/brain/d624398b-337b-48ac-84ae-7c71c554951d/.system_generated/logs/transcript_full.jsonl):

1. **Three-Version World History (`content_versions` at `L653`, `L660`):**
   - `v1.0.0` Draft 1 (4 components): `sha256:64af835fd2b5f3e4b9e8744dbc3cc977e64d730c46eca37e6202f5a1e76f7e28` — created `2026-12-09T02:01:07.833173+00:00` (`L374` `world_save_draft`).
   - `v1.0.0` Draft 2 (5 components, added `audit-log`): `sha256:468ddbe0870e58d5288a153efeebae24c1c5fdc16e0c8fff34c2cf4cf641fde5` — created `2026-12-09T03:29:34.561246+00:00` (`L616` `world_save_draft`).
   - `v1.0.0` Draft 3 (6 components, added `telemetry-store`): `sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74` — created `2026-12-09T06:25:06.949242+00:00` (`L649` `world_save_draft`).
   - At `06:25:31Z` and `06:32:39Z`, `head_hash` remained `null` and `world_scenarios` (`L662`) returned `{"scenarios": []}`. Later MCP reads at `07:35Z–07:40Z` (`L795`, `L798`) returned `504 Gateway Time-out`, and at `15:56Z` (`L1498`) Swan MCP OAuth blocked on unauthorized scope `queues.manage`. No further MCP calls succeeded on Dec 9.
2. **Scenario Compile / Admission Logs:** All Dec 9 `16:27Z–19:49Z` scenario admission iterations occurred via manual web ZIP upload (`Import & check`), evidenced by contemporaneous user error/pass prompts (`L1666`–`L1910`) and local WSL `check.py` / `pack.py` runs (`L2000`–`L2006`). Zero platform-issued admission IDs or baseline-agent play transcripts exist in `transcript_full.jsonl` or workspace files. (A spawned browser subagent transcript `402536a0-6d34-42bc-ae4b-1d59ed2fb2cd` was inaccessible from the sandbox with `Access is denied`.)

---

## 3. Complete Evidence Provenance & Hash Matrix

### A. Pre-Deadline Contemporaneous Work (`<= 2026-12-09T20:00Z`)

| Evidence Item & Original Location | Creation / Modification Timestamp (UTC) | SHA-256 Digest | Proves Original Work? | Proves Original Submission? | Legitimate Regrade Support? | Unresolved Uncertainty |
|---|---|---|---|---|---|---|
| **Admitted Scenario 1 ZIP:** [silent-floor-drop.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/silent-floor-drop.zip)<br>• `scenario.yaml` (`12,545 B`)<br>• `sealed.yaml` (`1,685 B`)<br>• `rubric.yaml` (`1,958 B`) | ZIP mtime: `2026-12-09T18:09:20.115Z`<br>Entries: `16:33:34Z` (`scenario`), `18:09:04Z` (`sealed`, `rubric`); exact disk mtimes match within 1s | ZIP: `544363F134545B570620BDC316622693F78C21CBACB303204BBA583159E64AC3`<br>• `B4173642C7A18BA527751D728B62DDD738045CDF599D5C72EDB7BE38106173E5`<br>• `6D3329129285551C17509B9190813ED858B55C4AE372B57EB9567DE5DE7D2FD9`<br>• `22493395B722964AAB85CF9DB2680D45B44A123595003977934EF09B998FC2AA`<br>(`match=True` for all 3) | **Yes** | **Partial** (proves pre-deadline build; Sim Hours admission ID `Unknown` locally) | **Yes** | Platform-side admission timestamp & baseline play trajectory are not saved locally. |
| **Admitted Scenario 2 ZIP:** [provider-usage-mismatch.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/provider-usage-mismatch.zip)<br>• `scenario.yaml` (`13,006 B`)<br>• `sealed.yaml` (`1,746 B`)<br>• `rubric.yaml` (`2,010 B`) | ZIP mtime: `2026-12-09T18:35:57.421Z`<br>Entries: `18:35:46Z` (`scenario`), `18:19:44Z` (`sealed`, `rubric`) | ZIP: `24C6E96B7705C596F2FBEC7A1485DE1732F8BF97FC65C562615DDA7D1D846762`<br>• `620B52854ED32BF6A16CED975D107E320DF7456F0269F715AB702EE45BAD658B`<br>• `82F8A7BF682705B31B54B49DE1BA40F5AFD235AC16BBE9DAB1EF9119000E369D`<br>• `5FC269D91FEF8C633DE6018C4879CCBA6AB2D981BD1AD70C54C2ECF8BAD17CD7`<br>(`match=True` for all 3) | **Yes** | **Partial** (built before deadline; user prompt `L1862` notes admitted) | **Yes** | Platform-side admission receipt & baseline play trajectory absent locally. |
| **Admitted Scenario 3 ZIP:** [compound-schema-drift.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/compound-schema-drift.zip)<br>• `scenario.yaml` (`13,862 B`, `seed_policy: {fixed: 4}`)<br>• `sealed.yaml` (`1,979 B`)<br>• `rubric.yaml` (`2,446 B`) | ZIP mtime: `2026-12-09T19:48:55.323Z`<br>Entries: `19:46:44Z` (`scenario`), `19:36:32Z` (`sealed`, `rubric`); built 11m before `20:00Z` | ZIP: `DC395F0D3D4C37F793D8DBF38E39B9C31FCAC312655EA4C4B92A02B5893F32D8`<br>• `84D7C5478FA55EB951EFA23F9EBCE1928EF521466DB7886FD6089922B01529B9`<br>• `2672D106D2B2BE57C7D8337DD0499467BB14FB390F691E895F8C2214D9DD0413`<br>• `3F986606C42D5A1E2A29D58460482905C5E83A0A22CBFBB4CD6B33862A8B72F7`<br>(`match=True` for all 3) | **Yes** | **Partial** (`pack.py` at `19:48:55Z`; user reported `3/3` admitted on Dec 9) | **Yes** | Exact upload minute (`before/after 20:00Z` vs `21:00Z`) and admission ID on Sim Hours portal are **Unknown**. |
| **Obsolete Scenario 3 Attempt:** [fallback-ignores-floor.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/fallback-ignores-floor.zip)<br>• `scenario.yaml` (`11,617 B`), `sealed.yaml` (`1,935 B`), `rubric.yaml` (`2,027 B`) | ZIP mtime: `2026-12-09T18:42:36.566Z` | ZIP: `AEDEB82AB220F1238A45F812E6DADD9AF15E82D6EF42DD69714EF087C88CF748`<br>• `689A559...`, `9D7240E...`, `FA004D9...` (`match=True`) | **Yes** (failed attempt) | **No** (failed compilation, rejected) | **Context only** (proves `compound-schema-drift` replaced an unrepairable draft) | None — clearly invalid (`software/` ID prefix & unimplemented fix hooks). |
| **6-Component `world.v2` Draft Payload:** `transcript_full.jsonl` L646–661 | Saved on Swan: `2026-12-09T06:25:06.949242+00:00` | Swan digest: `b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`<br>Raw req JSON: `dee3addd5e737e9816308a191886fd22de389be6b8faa927a3b4f716230677de` | **Yes** | **Partial** (proves saved `world.v2` draft on Swan pre-deadline; **not** in `interim/world/`) | **Yes** (if exported cleanly & labeled as transcript export) | Whether `world.v2` was published (`head_hash`) or edited in Sim Hours UI after `06:32:55Z` is **Unknown**. |
| **Working Package ZIP:** [TRP2_Week1_interim_working_package.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_interim_working_package.zip)<br>(`7` files: `world.yaml`, `incident-01..03.md`, `SOURCES.md`, `README.md`, `world-offline-check.txt`) | Archive mtime: `2026-12-08T12:36:11.157Z`<br>All 7 internal entries stamped `2026-12-08T09:04:30Z` | ZIP (`9,477 B`): `99DCE6B039C8C7234BCC858EF38F0E21462BE9F2BD6A37854BED4CD88A13FCAA`<br>• `world/world.yaml`: `DA3B0C38E6126FC2CBBD4BB5D29ED47F1A98EFCBA514DDADE397823589F61836`<br>• `SOURCES.md`: `F1B16E3E0A680201EA6D1B8C6283009F14C38FF576A6499DEA4C3A17E4849C07`<br>• `incident-01..03.md`: `ECA7EE...`, `9C37EE...`, `E772E3...`<br>• `world-offline-check.txt`: `6D7BD36C...` | **Yes** | **No** (never unpacked into `interim/` or admitted on Swan; represents conceptual `world.v1`) | **Limited / Contextual** (proves original Dec 8 citations & Incidents 01–03 design work existed, though not used in admitted scenarios) | Cannot substitute for the admitted `world.v2` or admitted scenarios; only supports provenance of early citations/concepts. |
| **Contemporaneous Audit Docs:** [CHALLENGE_COMPLIANCE_REVIEW.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/CHALLENGE_COMPLIANCE_REVIEW.md), [INTERIM_TO_FINAL_INCIDENT_CROSSWALK.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/INTERIM_TO_FINAL_INCIDENT_CROSSWALK.md) | `2026-12-09T02:18:55Z` & `2026-12-09T07:27:57Z` | Text docs | **Yes** | **No** (internal planning docs, not official submission files) | **Yes** (documents platform fault constraints & `world_simulate` runs) | Internal docs, not grading deliverables. |
| **Stale Interim Package Note:** [SCENARIO_PACKAGES_REPORT.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/SCENARIO_PACKAGES_REPORT.md) | `2026-12-09T16:15:37.393Z` | Text doc | **Yes** (early snapshot) | **No** (written before final fixes & before `compound-schema-drift`) | **No** (conflicts with final admitted Scenario 3) | Reflects superseded 3rd scenario (`fallback-ignores-floor`). |
| **Empty Repo Deliverables:** [ADMISSION.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/ADMISSION.md), [PLAYS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/PLAYS.md), [SOURCES.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/SOURCES.md), [PREDICTIONS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/PREDICTIONS.md), `interim/world/` | `2026-12-08T13:05Z–13:36Z` (`interim/world/` empty) | N/A | **No** (templates only) | **Damaging / Incomplete** | **No** | Proves repository side of Interim submission was incomplete/uncommitted on Dec 9. |

### B. Post-Submission / Recovery Artifacts (`2026-12-10` or Post-Interim Final Prep)
- **Final Plugin & Synthetic Test Suite (`src/`, `tests/`, `evaluation/`):** Built starting `2026-12-09T12:42Z`–`2026-12-10`; passes `62/62` synthetic unit tests on `2026-12-10`. **Does NOT prove Interim Dec 9 work or Interim submission.** Cannot be offered as Interim evidence unless a tutor explicitly asks how Final design relates to Interim scenarios.
- **Regrade Reports (`INTERIM_REGRADE_AUDIT.md`, `INTERIM_REGRADE_EVIDENCE_REGISTER.md`, this file):** Created `2026-12-10` strictly as **recovery & verification audits**; clearly non-contemporaneous.

---

## 4. Official Repository Requirement vs. Platform Admission

Both [TRP.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP.pdf) (p. 9) and [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) (pp. 8, 15) mandate **two distinct halves** for Interim:
1. **Platform Admission (`Sim Hours`):** World + `>=3` scenarios passing automatic Admission checks and played by a baseline agent.
2. **Committed Repository Package (`Git link + commit`):** `interim/world/`, `interim/ADMISSION.md`, `interim/SOURCES.md`, and `PREDICTIONS.md` committed by the Interim deadline, against which Parrot's interview (`25%`) and rubric rows (`Realism 35%`, `Sealed 25%`, `Predictions 15%`) are checked.

**Verified Conclusion:** Local cryptographic and timestamp evidence supports **Platform Readiness / Pre-Deadline Packaging** for all 3 admitted scenario ZIPs (`18:09Z`–`19:48Z`) and Swan `world.v2` draft creation (`06:25Z`, `sha256:b5fc4693...`), **but does NOT show repository completeness** (`0` Git commits, empty `interim/world/`, `NOT STARTED` markdown deliverables).

---

## 5. Readiness Summary for Regrading

### Evidence Ready to Present (Verified Contemporaneous Provenance)
1. **Three pre-deadline scenario ZIPs** with exact matching extracted YAMLs and verified SHA-256 digests (`silent-floor-drop.zip` at `18:09:20Z`, `provider-usage-mismatch.zip` at `18:35:57Z`, `compound-schema-drift.zip` at `19:48:55Z`).
2. **Exact 6-component `world.v2` definition** (`software/habtamuararsie-copperline-agent-platform@1.0.0`, Swan hash `sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`) validated (`06:24:12Z`) and saved (`06:25:06Z`) in `transcript_full.jsonl` L646–661.
3. **Platform constraint documentation** (`docs/CHALLENGE_COMPLIANCE_REVIEW.md`, `docs/INTERIM_TO_FINAL_INCIDENT_CROSSWALK.md`, `L1498` `queues.manage` scope block, `L795` `504` errors) explaining why scenarios targeted `policy_field_renamed` and `usage_fields_renamed` rather than unsupported custom faults.
4. **Early conceptual work & citations (`2026-12-08T09:04:30Z`)** inside `TRP2_Week1_interim_working_package.zip` (`99DCE6B0...`), strictly framed as pre-Swan conceptual drafts rather than submitted Sim Hours files.

### Evidence Still Requiring Confirmation (Must Not Be Claimed Without Platform/Tutor Proof)
1. **Sim Hours admission receipts, upload timestamps, and exact `world.v2` state on the portal** after `2026-12-09T06:32:55Z` (e.g., whether `compound-schema-drift.zip` finished uploading before `20:00Z` vs `21:00Z`, and whether `world.v2` remained `draft` or was published).
2. **Baseline-agent play transcripts & human play logs** on all 3 admitted scenarios (absent locally).
3. **Criterion-level score breakdown behind `43/100`** and **Parrot interview transcript / notes**.
4. **Tutor permission** regarding whether exporting the verified Dec 9 `world.v2` and portal admission/play records into `interim/world/`, `ADMISSION.md`, `PLAYS.md`, and `SOURCES.md` is permitted under regrade rules (and how unfilled `PREDICTIONS.md` should be handled).
