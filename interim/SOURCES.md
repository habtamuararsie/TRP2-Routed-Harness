# Interim Sources and Provenance - The Routed Harness

**Status:** Reconciled from package folders and available reports on 2026-12-12. `Documented` means a source was opened/inspected; `Designed` is scenario construction; `Observed` requires a direct run record. Static plausibility does not prove runtime behavior or Sim Hours admission.

## Mechanism-to-source register

| Mechanism / scenario | Evidence source | Label | What it supports / limitation |
|---|---|---|---|
| `silent-floor-drop`: policy schema rename can bypass a sensitive path floor if enforcement and configuration drift | `src/policy/enforcer.mjs`, `tests/policy-boundary.test.mjs`; scenario public/sealed files; prior Sim Hours compiler/admission recovery report | Designed + locally tested mechanism; user-reported admission | Code/test support the invariant and scenario design. Tests do not prove a historical production incident. Scenario admission is user-reported without direct receipt ID. |
| `provider-usage-mismatch`: provider usage field rename can break cached/uncached accounting | `src/plugin/index.mjs` usage mapping, `src/telemetry/trace-writer.mjs`; provider docs below; scenario package | Designed | The schema/accounting failure mode is plausible. No real provider response in this project has triggered it. |
| `compound-schema-drift`: simultaneous policy/provider schema drift can leave floors and usage mismatched | Local code, tests and scenario package | Designed | Composite scenario mechanism; not an observed incident. |
| Rejected `fallback-ignores-floor` package | Scenario package and `INTERIM_SIMHOURS_ADMISSION_RECOVERY.md` | Historical package; user-reported rejected | Retained for history; do not count among the three reportedly admitted packages. |
| Anthropic prompt-cache TTL and pricing behavior | Anthropic, [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), accessed 2026-12-12; [model pricing](https://platform.claude.com/docs/en/about-claude/pricing), accessed 2026-12-12 | Documented | Official API behavior/pricing only. Does not establish Pi adapter behavior or a live cache hit. |
| OpenAI cache reads, writes, TTL/retention, and usage fields | OpenAI, [Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching), accessed 2026-12-12; [API pricing](https://platform.openai.com/pricing), accessed 2026-12-12 | Documented | Official docs only. Pricing/model availability is model/tier dependent; no OpenAI call was made. |
| Pi extension lifecycle, model selection, context compaction, thinking blocks | `docs/PI_1_8_0_EXTENSION_API_AUDIT.md` (historical inspection of Pi `1.8.0` package/source) | Documented from prior source audit; runtime behavior pending | Source/API notes are not a current live next-call or compaction test. |
| Prompt injection / task text must not override sensitive policy | `src/policy/enforcer.mjs`, `tests/policy-boundary.test.mjs`, diagnostic auth-floor trace | Implemented/tested offline; diagnostic trace uses synthetic models | The code path and synthetic test support the claim; no five-task benchmark or provider run exists. |
| Jev injection evaluation cited in the challenge material | Challenge source's cited `Jev injection report 2026` reference | Pending direct inspection | Do not cite benchmark number or use as observed Copperline evidence until the report is read and verified. |

## Source and admission limitations

- The official PDFs and authoring ZIPs are available locally in the ignored `docs/references/` directory.
- `docs/reports/INTERIM_ORIGINAL_EVIDENCE_VERIFICATION.md` documents a validated/saved world draft hash from Swan responses; historical state is a draft, not proof of current publication.
- `docs/reports/INTERIM_SIMHOURS_ADMISSION_RECOVERY.md` distinguishes direct platform evidence from user-reported UI results. It records user-reported 3/3 admission, but says admission IDs/receipts and plays/debriefs are missing locally.
- Local offline tests and this source register do not establish Admission or human/baseline-agent play.
