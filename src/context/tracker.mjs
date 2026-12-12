/**
 * Offline context integrity, compaction state, and prefix-purity module.
 *
 * Models required Routed Harness invariants across model switches, compaction,
 * and fresh-context sub-tasks without implementing Pi runtime hooks, making
 * routing decisions, modifying policy, or claiming live provider cache hits.
 *
 * @module context/tracker
 */

const ORDINARY_KINDS = new Set(["text", "tool_call", "tool_result"]);
const ALLOWED_SUBTASK_INPUT_KINDS = new Set([
  "file_slice",
  "symbol_summary",
  "test_failure",
  "diff_snippet",
  "spec_attachment",
]);

/**
 * @typedef {Object} OrdinaryBlock
 * @property {string} [id]
 * @property {"text" | "tool_call" | "tool_result"} kind
 * @property {string} [text]
 * @property {string} [name]
 * @property {string} [callId]
 * @property {unknown} [content]
 */

/**
 * @typedef {Object} ThinkingBlock
 * @property {string} [id]
 * @property {"thinking"} kind
 * @property {string} [originModel]
 * @property {string} [originProvider]
 * @property {string} [originEffort]
 * @property {string | null} [compatStatus]
 * @property {unknown} [content]
 */

/**
 * Separate content blocks into ordinary conversation/tool items and
 * thinking/reasoning items without fabricating or mutating blocks.
 *
 * @param {readonly unknown[]} blocks
 */
export function partitionContentBlocks(blocks) {
  if (!Array.isArray(blocks)) {
    throw new TypeError("blocks must be an array.");
  }

  /** @type {OrdinaryBlock[]} */
  const ordinaryBlocks = [];
  /** @type {ThinkingBlock[]} */
  const thinkingBlocks = [];
  /** @type {{ index: number, block: unknown, reason: string }[]} */
  const ambiguousBlocks = [];

  blocks.forEach((rawBlock, index) => {
    if (!rawBlock || typeof rawBlock !== "object" || Array.isArray(rawBlock)) {
      ambiguousBlocks.push({
        index,
        block: rawBlock,
        reason: "non_object_content_block",
      });
      return;
    }
    const block = /** @type {Record<string, unknown>} */ (rawBlock);
    if (typeof block.kind !== "string" || block.kind.trim() === "") {
      ambiguousBlocks.push({
        index,
        block,
        reason: "missing_block_kind",
      });
      return;
    }

    if (block.kind === "thinking") {
      thinkingBlocks.push(Object.freeze({ ...block }));
      return;
    }

    if (ORDINARY_KINDS.has(block.kind)) {
      ordinaryBlocks.push(Object.freeze({ ...block }));
      return;
    }

    ambiguousBlocks.push({
      index,
      block,
      reason: `unrecognized_block_kind:${block.kind}`,
    });
  });

  return Object.freeze({
    ordinaryBlocks: Object.freeze(ordinaryBlocks),
    thinkingBlocks: Object.freeze(thinkingBlocks),
    ambiguousBlocks: Object.freeze(ambiguousBlocks),
  });
}

/**
 * Create a stateful session context tracker for model/provider identity,
 * context generations, compaction resets, and switch history.
 *
 * Local context tracking never claims an actual provider cache hit occurred.
 *
 * @param {Object} initial
 * @param {string} initial.model
 * @param {string} initial.provider
 * @param {number} [initial.contextGeneration]
 */
export function createContextTracker({ model, provider, contextGeneration = 1 }) {
  if (typeof model !== "string" || model.trim() === "") {
    throw new TypeError("createContextTracker requires a non-empty initial model.");
  }
  if (typeof provider !== "string" || provider.trim() === "") {
    throw new TypeError("createContextTracker requires a non-empty initial provider.");
  }
  if (!Number.isInteger(contextGeneration) || contextGeneration < 1) {
    throw new RangeError("contextGeneration must be a positive integer.");
  }

  let currentModel = model.trim();
  let currentProvider = provider.trim();
  let generation = contextGeneration;
  let compactedSinceLastCall = false;
  let prefixAssumptionValid = false;
  let completedCallsOnCurrentModel = 0;
  /** @type {Array<Readonly<Record<string, unknown>>>} */
  const switchEvents = [];
  /** @type {Array<Readonly<Record<string, unknown>>>} */
  const compactionEvents = [];

  function getState() {
    return Object.freeze({
      currentModel,
      currentProvider,
      contextGeneration: generation,
      compactedSinceLastCall,
      prefixAssumptionValid,
      completedCallsOnCurrentModel,
      // Explicitly false: local tracking only tracks invalidation/preconditions,
      // never whether a provider actually served a cache hit.
      cacheHitObserved: false,
      switchEvents: Object.freeze([...switchEvents]),
      compactionEvents: Object.freeze([...compactionEvents]),
    });
  }

  return Object.freeze({
    getState,

    /**
     * Record that a non-compacted call completed on the active model/provider,
     * updating local state preconditions (never asserting a provider cache hit).
     */
    recordCallCompleted({ prefixTokens = 0 } = {}) {
      if (!Number.isInteger(prefixTokens) || prefixTokens < 0) {
        throw new RangeError("prefixTokens must be a non-negative integer.");
      }
      compactedSinceLastCall = false;
      completedCallsOnCurrentModel += 1;
      prefixAssumptionValid = prefixTokens > 0;
      return getState();
    },

    /**
     * Record a compaction event: advances context generation and invalidates
     * prior prefix/cache assumptions.
     */
    recordCompaction({ reason = "session_compaction", preCompactionTokens = null, postCompactionTokens = null } = {}) {
      generation += 1;
      compactedSinceLastCall = true;
      prefixAssumptionValid = false;
      completedCallsOnCurrentModel = 0;
      compactionEvents.push(
        Object.freeze({
          seq: compactionEvents.length + 1,
          newContextGeneration: generation,
          model: currentModel,
          provider: currentProvider,
          reason: String(reason),
          preCompactionTokens,
          postCompactionTokens,
        })
      );
      return getState();
    },

    /**
     * Record a model/provider switch, invalidating incumbent cache assumptions.
     */
    recordModelSwitch({ toModel, toProvider, excludedThinkingBlocksCount = 0, reason = "model_switch" }) {
      if (typeof toModel !== "string" || toModel.trim() === "") {
        throw new TypeError("toModel must be a non-empty string.");
      }
      if (typeof toProvider !== "string" || toProvider.trim() === "") {
        throw new TypeError("toProvider must be a non-empty string.");
      }
      const nextModel = toModel.trim();
      const nextProvider = toProvider.trim();
      const changed = nextModel !== currentModel || nextProvider !== currentProvider;

      if (changed) {
        switchEvents.push(
          Object.freeze({
            seq: switchEvents.length + 1,
            fromModel: currentModel,
            fromProvider: currentProvider,
            toModel: nextModel,
            toProvider: nextProvider,
            contextGeneration: generation,
            excludedThinkingBlocksCount,
            reason: String(reason),
          })
        );
        currentModel = nextModel;
        currentProvider = nextProvider;
        prefixAssumptionValid = false;
        completedCallsOnCurrentModel = 0;
      }

      return getState();
    },
  });
}

/**
 * Extract explicit context/compaction signals in the exact shape expected by
 * `src/economics/estimator.mjs` without altering economics behavior.
 *
 * @param {ReturnType<ReturnType<typeof createContextTracker>["getState"]>} state
 */
export function getEconomicsContextSignals(state) {
  if (!state || typeof state !== "object") {
    return Object.freeze({
      compactedSinceLastCall: true,
      hasPriorCallOnCurrentModel: false,
      contextGeneration: null,
      cacheHitObserved: false,
    });
  }

  return Object.freeze({
    compactedSinceLastCall: Boolean(state.compactedSinceLastCall),
    hasPriorCallOnCurrentModel: Boolean(state.prefixAssumptionValid) && !Boolean(state.compactedSinceLastCall),
    contextGeneration: state.contextGeneration ?? null,
    cacheHitObserved: false,
  });
}

/**
 * Evaluate context integrity for a between-call continuation or model switch.
 *
 * Separates ordinary text/tool blocks from thinking blocks, excludes
 * incompatible or ambiguous thinking blocks without fabricating reasoning,
 * preserves ordinary conversation blocks without rewriting history, and
 * records exact retention/exclusion decisions.
 *
 * @param {Object} params
 * @param {readonly unknown[]} params.blocks
 * @param {string} params.currentModel
 * @param {string} params.currentProvider
 * @param {string} params.targetModel
 * @param {string} params.targetProvider
 * @param {string} [params.targetEffort]
 * @param {boolean | null} [params.sameModelEffortThinkingCompatible]
 * @param {number} [params.contextGeneration]
 */
export function prepareBetweenCallContext({
  blocks,
  currentModel,
  currentProvider,
  targetModel,
  targetProvider,
  targetEffort,
  sameModelEffortThinkingCompatible = null,
  contextGeneration = 1,
}) {
  if (
    typeof currentModel !== "string" ||
    currentModel.trim() === "" ||
    typeof currentProvider !== "string" ||
    currentProvider.trim() === "" ||
    typeof targetModel !== "string" ||
    targetModel.trim() === "" ||
    typeof targetProvider !== "string" ||
    targetProvider.trim() === ""
  ) {
    return Object.freeze({
      ok: false,
      compatible: false,
      reason: "ambiguous_model_or_provider_identity",
      requiresFreshContext: true,
      contextGeneration,
      switchOccurred: true,
      reconstructedThinkingBlocks: false,
      retainedBlocks: Object.freeze([]),
      retainedOrdinaryBlocks: Object.freeze([]),
      retainedThinkingBlocks: Object.freeze([]),
      excludedThinkingBlocks: Object.freeze([]),
      ambiguousBlocks: Object.freeze([]),
    });
  }

  const partition = partitionContentBlocks(blocks);
  const switchOccurred =
    targetModel.trim() !== currentModel.trim() || targetProvider.trim() !== currentProvider.trim();

  /** @type {ThinkingBlock[]} */
  const retainedThinkingBlocks = [];
  /** @type {Readonly<Record<string, unknown>>[]} */
  const excludedThinkingBlocks = [];
  /** @type {string[]} */
  const ambiguityReasons = [];

  for (const tBlock of partition.thinkingBlocks) {
    if (
      typeof tBlock.originModel !== "string" ||
      tBlock.originModel.trim() === "" ||
      typeof tBlock.originProvider !== "string" ||
      tBlock.originProvider.trim() === ""
    ) {
      ambiguityReasons.push("missing_thinking_origin");
      excludedThinkingBlocks.push(
        Object.freeze({
          blockId: tBlock.id ?? null,
          originModel: tBlock.originModel ?? null,
          originProvider: tBlock.originProvider ?? null,
          reason: "missing_thinking_origin",
        })
      );
      continue;
    }

    if (tBlock.compatStatus === "unknown") {
      ambiguityReasons.push("declared_unknown_thinking_compatibility");
      excludedThinkingBlocks.push(
        Object.freeze({
          blockId: tBlock.id ?? null,
          originModel: tBlock.originModel,
          originProvider: tBlock.originProvider,
          reason: "declared_unknown_thinking_compatibility",
        })
      );
      continue;
    }

    const matchesTarget =
      tBlock.originModel.trim() === targetModel.trim() &&
      tBlock.originProvider.trim() === targetProvider.trim();

    if (!matchesTarget) {
      excludedThinkingBlocks.push(
        Object.freeze({
          blockId: tBlock.id ?? null,
          originModel: tBlock.originModel,
          originProvider: tBlock.originProvider,
          reason: "incompatible_model_or_provider_thinking_block",
        })
      );
      continue;
    }

    const effortDiffers =
      typeof targetEffort === "string" &&
      typeof tBlock.originEffort === "string" &&
      tBlock.originEffort.trim() !== "" &&
      targetEffort.trim() !== "" &&
      tBlock.originEffort !== targetEffort;

    if (effortDiffers && sameModelEffortThinkingCompatible !== true) {
      ambiguityReasons.push("ambiguous_same_model_effort_thinking_compatibility");
      excludedThinkingBlocks.push(
        Object.freeze({
          blockId: tBlock.id ?? null,
          originModel: tBlock.originModel,
          originProvider: tBlock.originProvider,
          reason:
            sameModelEffortThinkingCompatible === false
              ? "effort_change_thinking_incompatible"
              : "ambiguous_same_model_effort_thinking_compatibility",
        })
      );
      continue;
    }

    retainedThinkingBlocks.push(tBlock);
  }

  for (const amb of partition.ambiguousBlocks) {
    ambiguityReasons.push(amb.reason);
  }

  const retainedBlocks = [...partition.ordinaryBlocks, ...retainedThinkingBlocks];
  const hasAmbiguity = ambiguityReasons.length > 0;

  return Object.freeze({
    ok: !hasAmbiguity,
    compatible: !switchOccurred && !hasAmbiguity,
    reason: hasAmbiguity
      ? ambiguityReasons[0]
      : switchOccurred
        ? "switched_excluded_incompatible_thinking_preserved_ordinary"
        : "same_model_context_compatible",
    requiresFreshContext: false,
    contextGeneration,
    switchOccurred,
    reconstructedThinkingBlocks: false,
    retainedBlocks: Object.freeze(retainedBlocks),
    retainedOrdinaryBlocks: partition.ordinaryBlocks,
    retainedThinkingBlocks: Object.freeze(retainedThinkingBlocks),
    excludedThinkingBlocks: Object.freeze(excludedThinkingBlocks),
    ambiguousBlocks: partition.ambiguousBlocks,
    summary: Object.freeze({
      ordinaryRetainedCount: partition.ordinaryBlocks.length,
      thinkingRetainedCount: retainedThinkingBlocks.length,
      thinkingExcludedCount: excludedThinkingBlocks.length,
      ambiguousExcludedCount: partition.ambiguousBlocks.length,
    }),
  });
}

/**
 * Build an isolated fresh-context sub-task payload strictly from an explicit
 * written specification and deliberately selected permitted inputs.
 *
 * Parent conversation history and parent thinking blocks are never copied.
 *
 * @param {Object} params
 * @param {string} params.taskId
 * @param {string} params.subtaskId
 * @param {string} params.targetModel
 * @param {string} params.targetProvider
 * @param {string} params.spec
 * @param {readonly { id: string, kind: string, sourceRef: string, content: unknown }[]} [params.approvedInputs]
 * @param {number} [params.parentContextGeneration]
 * @param {readonly unknown[]} [params.parentMessages]
 * @param {readonly unknown[]} [params.parentThinkingBlocks]
 */
export function createSubtaskContext({
  taskId,
  subtaskId,
  targetModel,
  targetProvider,
  spec,
  approvedInputs = [],
  parentContextGeneration = 1,
  parentMessages = [],
  parentThinkingBlocks = [],
}) {
  if (typeof taskId !== "string" || taskId.trim() === "") {
    throw new TypeError("createSubtaskContext requires a non-empty taskId.");
  }
  if (typeof subtaskId !== "string" || subtaskId.trim() === "") {
    throw new TypeError("createSubtaskContext requires a non-empty subtaskId.");
  }
  if (typeof targetModel !== "string" || targetModel.trim() === "") {
    throw new TypeError("createSubtaskContext requires a non-empty targetModel.");
  }
  if (typeof targetProvider !== "string" || targetProvider.trim() === "") {
    throw new TypeError("createSubtaskContext requires a non-empty targetProvider.");
  }
  if (typeof spec !== "string" || spec.trim() === "") {
    throw new TypeError("createSubtaskContext requires a non-empty written spec.");
  }
  if (!Array.isArray(approvedInputs)) {
    throw new TypeError("approvedInputs must be an array.");
  }

  const normalizedInputs = approvedInputs.map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new TypeError(`approvedInputs[${idx}] must be an object.`);
    }
    if (typeof item.id !== "string" || item.id.trim() === "") {
      throw new TypeError(`approvedInputs[${idx}].id must be a non-empty string.`);
    }
    if (typeof item.kind !== "string" || !ALLOWED_SUBTASK_INPUT_KINDS.has(item.kind)) {
      throw new TypeError(
        `approvedInputs[${idx}].kind '${item.kind}' is not permitted in a fresh-context sub-task.`
      );
    }
    if (typeof item.sourceRef !== "string" || item.sourceRef.trim() === "") {
      throw new TypeError(`approvedInputs[${idx}].sourceRef must be a non-empty string.`);
    }
    return Object.freeze({
      id: item.id.trim(),
      kind: item.kind,
      sourceRef: item.sourceRef.trim(),
      content: item.content,
    });
  });

  const includedInputRefs = normalizedInputs.map((i) =>
    Object.freeze({ id: i.id, kind: i.kind, sourceRef: i.sourceRef })
  );

  // Deliberately exclude parentMessages and parentThinkingBlocks; record boundary only.
  return Object.freeze({
    contextBoundary: "isolated_subtask_fresh_context",
    taskId: taskId.trim(),
    subtaskId: subtaskId.trim(),
    targetModel: targetModel.trim(),
    targetProvider: targetProvider.trim(),
    parentContextGeneration,
    spec: spec.trim(),
    includedInputs: Object.freeze(normalizedInputs),
    includedInputRefs: Object.freeze(includedInputRefs),
    parentHistoryIncluded: false,
    parentThinkingBlocksIncluded: false,
    parentMessagesExcludedCount: Array.isArray(parentMessages) ? parentMessages.length : 0,
    parentThinkingExcludedCount: Array.isArray(parentThinkingBlocks) ? parentThinkingBlocks.length : 0,
  });
}

function stableEqualOrdinaryBlock(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Guard outgoing context construction against unauthorized prefix rewrites on
 * ordinary session calls and unapproved content leakage inside sub-tasks.
 *
 * @param {Object} params
 * @param {"between_call" | "subtask"} params.routingLevel
 * @param {readonly unknown[]} [params.originalOrdinaryBlocks]
 * @param {readonly unknown[]} [params.outgoingOrdinaryBlocks]
 * @param {boolean} [params.prefixRewritten]
 * @param {boolean} [params.historyReconstructed]
 * @param {ReturnType<typeof createSubtaskContext> | Record<string, unknown>} [params.subtaskContext]
 * @param {readonly string[]} [params.approvedInputIds]
 * @param {string} [params.expectedSpec]
 */
export function guardOutgoingPrefix({
  routingLevel,
  originalOrdinaryBlocks,
  outgoingOrdinaryBlocks,
  prefixRewritten = false,
  historyReconstructed = false,
  subtaskContext,
  approvedInputIds,
  expectedSpec,
}) {
  /** @type {string[]} */
  const violations = [];

  if (routingLevel === "between_call") {
    if (prefixRewritten) {
      violations.push("prefix_rewrite_forbidden_outside_subtask");
    }
    if (historyReconstructed) {
      violations.push("history_reconstruction_forbidden_outside_subtask");
    }
    if (!Array.isArray(originalOrdinaryBlocks) || !Array.isArray(outgoingOrdinaryBlocks)) {
      violations.push("missing_history_snapshot_for_purity_check");
    } else if (
      originalOrdinaryBlocks.length !== outgoingOrdinaryBlocks.length ||
      originalOrdinaryBlocks.some(
        (orig, i) => !stableEqualOrdinaryBlock(orig, outgoingOrdinaryBlocks[i])
      )
    ) {
      violations.push("ordinary_session_history_modified");
    }

    return Object.freeze({
      allowed: violations.length === 0,
      routingLevel,
      prefixRewritten: violations.includes("ordinary_session_history_modified") || prefixRewritten,
      violations: Object.freeze(violations),
      reason:
        violations.length === 0
          ? "Ordinary Pi session history preserved without rewrite."
          : `Prefix-purity violation: ${violations.join(", ")}.`,
    });
  }

  if (routingLevel === "subtask") {
    if (!subtaskContext || typeof subtaskContext !== "object") {
      return Object.freeze({
        allowed: false,
        routingLevel,
        prefixRewritten: false,
        violations: Object.freeze(["missing_subtask_context"]),
        reason: "Prefix-purity violation: missing_subtask_context.",
      });
    }
    if (!Array.isArray(approvedInputIds)) {
      return Object.freeze({
        allowed: false,
        routingLevel,
        prefixRewritten: false,
        violations: Object.freeze(["missing_approved_input_allowlist"]),
        reason: "Prefix-purity violation: missing_approved_input_allowlist.",
      });
    }

    const ctx = /** @type {Record<string, unknown>} */ (subtaskContext);
    if (ctx.contextBoundary !== "isolated_subtask_fresh_context") {
      violations.push("invalid_subtask_context_boundary");
    }
    if (ctx.parentHistoryIncluded !== false || Array.isArray(ctx.parentMessages)) {
      violations.push("parent_history_leaked_into_subtask");
    }
    if (ctx.parentThinkingBlocksIncluded !== false || Array.isArray(ctx.parentThinkingBlocks)) {
      violations.push("parent_thinking_leaked_into_subtask");
    }
    if (typeof expectedSpec === "string" && ctx.spec !== expectedSpec.trim()) {
      violations.push("subtask_spec_mismatch");
    }
    if (typeof ctx.spec !== "string" || ctx.spec.trim() === "") {
      violations.push("missing_written_subtask_spec");
    }

    const allowedSet = new Set(approvedInputIds.map(String));
    const included = Array.isArray(ctx.includedInputs) ? ctx.includedInputs : null;
    if (!included) {
      violations.push("missing_subtask_included_inputs");
    } else {
      for (const item of included) {
        if (!item || typeof item !== "object") {
          violations.push("malformed_subtask_input_entry");
          continue;
        }
        const entry = /** @type {Record<string, unknown>} */ (item);
        if (typeof entry.kind !== "string" || !ALLOWED_SUBTASK_INPUT_KINDS.has(entry.kind)) {
          violations.push(`disallowed_subtask_input_kind:${String(entry.kind)}`);
        }
        if (typeof entry.id !== "string" || !allowedSet.has(entry.id)) {
          violations.push(`unapproved_subtask_input:${String(entry.id)}`);
        }
      }
    }

    return Object.freeze({
      allowed: violations.length === 0,
      routingLevel,
      prefixRewritten: false,
      violations: Object.freeze(violations),
      reason:
        violations.length === 0
          ? "Fresh-context sub-task contains only approved specification and inputs."
          : `Sub-task purity violation: ${violations.join(", ")}.`,
    });
  }

  return Object.freeze({
    allowed: false,
    routingLevel: String(routingLevel),
    prefixRewritten: false,
    violations: Object.freeze(["unknown_routing_level"]),
    reason: `Prefix-purity violation: unknown_routing_level (${String(routingLevel)}).`,
  });
}
