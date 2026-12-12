"""Thin Harbor 0.28.0 Pi wrapper loading the Routed Harness extension.

Loaded by Harbor via `--agent evaluation.routed_pi_agent:RoutedPiAgent` or
`--agent-import-path evaluation.routed_pi_agent:RoutedPiAgent` (omitting `--agent pi`).

Reuses `harbor.agents.installed.pi.Pi` without modifying installed Harbor files:
- Uploads the repository's `src/` modules and optional runtime config into
  Harbor's `_REMOTE_PI_CONFIG_DIR` (`/tmp/harbor-pi-agent/routed-harness`)
- Passes `--extension /tmp/harbor-pi-agent/routed-harness/src/plugin/index.mjs`
- Directs JSONL decision traces and receipts into `/logs/agent/{traces,receipts}`
  so Harbor persists them directly to the host trial output directory.
"""

from __future__ import annotations

import json
import shlex
from pathlib import Path
from typing import Literal, override

from pydantic import Field

from harbor.agents.installed.pi import Pi, PiOptions, _REMOTE_PI_CONFIG_DIR
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext

_REPO_ROOT = Path(__file__).resolve().parent.parent
_LOCAL_SRC_DIR = _REPO_ROOT / "src"
_REMOTE_HARNESS_DIR = _REMOTE_PI_CONFIG_DIR / "routed-harness"
_REMOTE_SRC_DIR = _REMOTE_HARNESS_DIR / "src"
_REMOTE_PLUGIN_ENTRYPOINT = _REMOTE_SRC_DIR / "plugin" / "index.mjs"
_REMOTE_RUNTIME_CONFIG = _REMOTE_HARNESS_DIR / "config.json"


class RoutedPiOptions(PiOptions):
    """Configuration options extending Harbor's PiOptions without modifying Harbor."""

    policy_path: str | None = Field(
        default=None,
        description="Host path to policy JSON file uploaded for the Routed Harness plugin.",
    )
    pricing_path: str | None = Field(
        default=None,
        description="Host path to pricing catalog JSON file uploaded for the plugin.",
    )
    config_a_path: str | None = Field(
        default=None,
        description="Optional host path to Config A baseline metadata JSON.",
    )
    engine_kind: Literal["deterministic", "model_backed"] = Field(
        default="deterministic",
        description="Advisory decision engine kind configured for the plugin.",
    )
    auto_select_virtual_model: bool = Field(
        default=False,
        description="Whether before_agent_start switches to the registered virtual model automatically.",
    )
    routing_disabled: bool = Field(
        default=False,
        description="Start with automatic routing disabled for a pinned A/B baseline; policy floors remain active.",
    )
    initial_provider: str | None = Field(default=None, description="Provider for an explicitly pinned A/B baseline.")
    initial_model: str | None = Field(default=None, description="Model for an explicitly pinned A/B baseline.")
    initial_effort: str | None = Field(default=None, description="Effort for an explicitly pinned A/B baseline.")


class RoutedPiAgent(Pi):
    """Harbor agent subclassing Pi to attach the local Routed Harness extension."""

    options_model = RoutedPiOptions
    options: RoutedPiOptions

    @staticmethod
    @override
    def name() -> str:
        return "routed-pi"

    @override
    def build_cli_flags(self) -> str:
        base_flags = super().build_cli_flags()
        ext_flag = f"--extension {shlex.quote(_REMOTE_PLUGIN_ENTRYPOINT.as_posix())}"
        return f"{base_flags} {ext_flag}".strip()

    def _build_uploaded_runtime_config(self) -> dict[str, object]:
        trace_dir = (self.environment_logs_dir / "traces").as_posix()
        receipt_dir = (self.environment_logs_dir / "receipts").as_posix()
        payload: dict[str, object] = {
            "tracesDir": trace_dir,
            "receiptsDir": receipt_dir,
            "runId": self.session_id or "harbor-routed-run",
            "taskId": self.session_id or "harbor-task",
            "engineKind": self.options.engine_kind,
            "autoSelectVirtualModel": self.options.auto_select_virtual_model,
            "routingDisabled": self.options.routing_disabled,
        }
        if self.options.policy_path:
            payload["policy"] = json.loads(
                Path(self.options.policy_path).read_text(encoding="utf-8")
            )
        if self.options.pricing_path:
            payload["pricingCatalog"] = json.loads(
                Path(self.options.pricing_path).read_text(encoding="utf-8")
            )
        if self.options.config_a_path:
            payload["configA"] = json.loads(
                Path(self.options.config_a_path).read_text(encoding="utf-8")
            )
        if self.options.initial_model:
            if not (self.options.initial_provider and self.options.initial_effort):
                raise ValueError("initial_model requires initial_provider and initial_effort")
            selection = {
                "provider": self.options.initial_provider,
                "model": self.options.initial_model,
                "effort": self.options.initial_effort,
            }
            payload["initialSelection"] = selection
            payload["pinnedSelection"] = selection
        return payload

    async def _upload_harness_bundle(self, environment: BaseEnvironment) -> None:
        await self._ensure_config_dir(environment)
        harness_root = shlex.quote(_REMOTE_HARNESS_DIR.as_posix())
        await self.exec_as_agent(
            environment,
            command=f"mkdir -p {harness_root}",
        )
        await environment.upload_dir(
            source_dir=_LOCAL_SRC_DIR,
            target_dir=_REMOTE_SRC_DIR.as_posix(),
        )
        if environment.default_user is not None:
            owner = shlex.quote(str(environment.default_user))
            await self.exec_as_root(
                environment,
                command=f"chown -R {owner} {harness_root} && chmod -R u+rwX {harness_root}",
            )

        await self._upload_config_text(
            environment,
            content=json.dumps({"type": "module"}, indent=2) + "\n",
            remote_path=(_REMOTE_HARNESS_DIR / "package.json").as_posix(),
            filename="package.json",
        )
        runtime_config = self._build_uploaded_runtime_config()
        await self._upload_config_text(
            environment,
            content=json.dumps(runtime_config, indent=2) + "\n",
            remote_path=_REMOTE_RUNTIME_CONFIG.as_posix(),
            filename="config.json",
        )

    @override
    async def run(
        self,
        instruction: str,
        environment: BaseEnvironment,
        context: AgentContext,
    ) -> None:
        await self._upload_harness_bundle(environment)
        await super().run(instruction, environment, context)
