/**
 * HumanLens orchestration: the actual evaluator-optimizer LOOP around the endpoint and validators
 * already built (src/director/humanlens.ts, server/director/humanlens.ts).
 *
 * Sequence (matches the sprint's required pipeline exactly):
 *   1. World already built and technically validated BEFORE this module runs (the caller passes
 *      in a live WorldStore whose current state is the just-built world; technical validation for
 *      an engine world is EngineResult.quality, computed by src/engine/orchestrator.ts).
 *   2. Capture representative images through an INJECTED capture function (see `CaptureProvider`
 *      below) — this module defines the contract, it does not implement capture. Capture lives in
 *      src/render/** (Kilo's ownership area).
 *   3. Submit images + prompt + requirements + world context to HumanLens.
 *   4. Validate the structured findings (src/director/humanlens.ts, already built).
 *   5. Translate findings-with-repairs into ONE WorldProposal and run it through the EXISTING
 *      validated pipeline (translateProposal -> applyTranslation), exactly like a normal Director
 *      edit. No new mutation path is introduced.
 *   6. Revalidate the live World (not the original WorldSpec, which repairs do not touch): a
 *      lightweight geometry/collision/door-clearance check reusing src/engine/worldQuery.ts's
 *      existing read-only queries, since the Quality Validator (src/engine/validator.ts) checks a
 *      WorldSpec + its build result, not a mutated live World.
 *   7. Bounded repeat (HUMANLENS_LIMITS.maxRepairCycles, default 2): only while there is something
 *      left to repair and a cycle actually changed something.
 *   8. Final review event; delivery.
 *
 * Every step emits an event through the SAME HumanLensProgress instance Kilo's vendored UI
 * consumes (src/ui/humanLensProgress.ts), using its own public methods only
 * (start/completePhase/setPhaseProgress/addFinding/applyRepair/error/complete) — no private state
 * is touched, no competing progress interface is created.
 */
import type { World } from '../core/types';
import { footprintsOf, openingsOf, roomsOf } from '../engine/worldQuery';
import type { WorldStore } from '../core/store';
import { applyTranslation } from './apply';
import { buildWorldContext } from './context';
import type { HumanLensClientResult, HumanLensRequestBody } from './client';
import { HUMANLENS_LIMITS, validateHumanLensReview, type HumanLensFinding, type HumanLensReview } from './humanlens';
import type { ProposalOperation, WorldProposal } from './schema';
import { translateProposal } from './translate';

// ---------------------------------------------------------------- capture contract

/**
 * What the orchestrator asks the renderer for, and what it must get back. This is the exact,
 * minimal handoff contract for Kilo's image-capture integration:
 *
 *   Required image format : image/png or image/jpeg, base64 WITHOUT a "data:" prefix.
 *   Maximum payload size   : HUMANLENS_REQUEST_LIMITS.maxImageBytes decoded per image
 *                            (server/director/humanlens.ts; currently 2 MB), at most
 *                            HUMANLENS_REQUEST_LIMITS.maxImages images total (currently 3).
 *   Camera viewpoints      : the orchestrator asks for named views via `CaptureRequest.views`
 *                            (e.g. "overhead", "eye-level: Living room", "Main gallery"); the
 *                            capture function decides the actual camera placement for each name
 *                            and returns one image per view it could produce. Returning fewer
 *                            images than requested is allowed (see `degraded` below) but at least
 *                            one image is required to proceed.
 *   Capture timing         : called once per review cycle, AFTER the world (and any repair from
 *                            the previous cycle) has settled — the orchestrator does not retry
 *                            capture itself; a capture failure ends the review for that cycle
 *                            (see CaptureResult.ok = false) and is reported as degraded, not
 *                            retried silently.
 *   World identity         : `worldId` is passed to the capture function so it can confirm it is
 *                            screenshotting the world the orchestrator thinks it is (defends
 *                            against a stale renderer still showing a previous world).
 *   Cancellation           : `signal` must be honoured; an aborted capture must resolve promptly
 *                            with `{ ok: false, reason: 'cancelled' }` rather than hang.
 *   Error handling         : any capture failure (WebGL context lost, renderer not ready, timeout)
 *                            returns `{ ok: false, reason: string }`; the orchestrator treats this
 *                            as a degraded review (never fabricates images, never retries forever).
 */
export interface CaptureView {
  readonly label: string;
}
export interface CaptureRequest {
  readonly worldId: string;
  readonly views: readonly CaptureView[];
  readonly signal: AbortSignal;
}
export interface CapturedImage {
  readonly label: string;
  readonly mimeType: 'image/png' | 'image/jpeg';
  /** Base64, no "data:" prefix. */
  readonly data: string;
}
export type CaptureResult = { readonly ok: true; readonly images: readonly CapturedImage[] } | { readonly ok: false; readonly reason: string };

/** Implemented by the renderer (Kilo's src/render/**); injected here, never implemented in this module. */
export type CaptureProvider = (request: CaptureRequest) => Promise<CaptureResult>;

/** The three views every review cycle asks for, per the sprint's "a small number of useful images" rule. */
export const DEFAULT_VIEWS: readonly CaptureView[] = [{ label: 'overhead' }, { label: 'eye-level' }, { label: 'functional-area' }];

// ---------------------------------------------------------------- progress event sink

/**
 * The exact subset of Kilo's HumanLensProgress (src/ui/humanLensProgress.ts) this orchestrator
 * drives. Typed narrowly here (not importing the UI class) so this module has zero dependency on
 * src/ui/** and cannot accidentally reach into its private state; any object with these methods
 * works, including the real HumanLensProgress instance or a test double.
 */
export interface ProgressSink {
  start(): void;
  completePhase(): void;
  setPhaseProgress(progress: number): void;
  addFinding(finding: { readonly id: string; readonly severity: 'info' | 'warning' | 'critical'; readonly category: string; readonly message: string; readonly location?: { x: number; y: number; z: number }; readonly suggestedRepair?: string }): void;
  applyRepair(repair: { readonly findingId: string; readonly action: string; readonly status: 'pending' | 'applying' | 'completed' | 'failed' }): void;
  error(error: Error): void;
  complete(degraded?: boolean): void;
}

/** A sink that does nothing; used when the caller has no UI attached (tests, headless runs). */
export const NULL_PROGRESS: ProgressSink = {
  start() {},
  completePhase() {},
  setPhaseProgress() {},
  addFinding() {},
  applyRepair() {},
  error() {},
  complete() {},
};

// ---------------------------------------------------------------- orchestration

export type HumanLensRequestFn = (body: HumanLensRequestBody, signal: AbortSignal) => Promise<HumanLensClientResult>;

/**
 * A proposed set of repairs for one cycle, shown to the user for approval BEFORE anything is
 * written to the world. HumanLens is an advisor: it recommends, the user decides. Each entry is
 * the human-readable action plus the finding it came from, so the confirmation dialog can name
 * exactly what will change.
 */
export interface HumanLensApprovalRequest {
  readonly cycle: number;
  readonly summary: string;
  readonly repairs: readonly {
    readonly findingId: string;
    readonly category: HumanLensFinding['category'];
    readonly severity: HumanLensFinding['severity'];
    readonly message: string;
    readonly action: string;
  }[];
}

/** Returns true to apply the proposed repairs, false to decline them. May be async (a UI dialog). */
export type HumanLensApprovalFn = (request: HumanLensApprovalRequest) => boolean | Promise<boolean>;

export interface HumanLensRunOptions {
  readonly store: WorldStore;
  readonly worldId: string;
  readonly prompt: string;
  readonly requirements: readonly string[];
  readonly capture: CaptureProvider;
  readonly request: HumanLensRequestFn;
  readonly progress?: ProgressSink;
  readonly signal?: AbortSignal;
  readonly model?: string;
  readonly maxCycles?: number;
  /**
   * User-approval gate. When supplied, each cycle's repairs are proposed to the user and applied
   * only if this returns true. When omitted (tests, headless runs), repairs apply as before.
   */
  readonly approve?: HumanLensApprovalFn;
}

export interface RepairRecord {
  readonly findingId: string;
  readonly operation: ProposalOperation;
  readonly status: 'applied' | 'rejected' | 'skipped';
  readonly reason?: string;
}

export interface HumanLensCycleResult {
  readonly review: HumanLensReview;
  readonly repairs: readonly RepairRecord[];
  readonly revalidation: LiveValidation;
}

export interface HumanLensRunResult {
  readonly ok: boolean;
  readonly degraded: boolean;
  readonly cycles: readonly HumanLensCycleResult[];
  readonly finalFindings: readonly HumanLensFinding[];
  readonly skippedReason?: string;
  readonly error?: string;
  /** 'approved' when the user accepted at least one repair batch, 'declined' when they rejected one, 'not-requested' when no approval gate was used or nothing was proposed. */
  readonly approval: 'approved' | 'declined' | 'not-requested';
}

/**
 * Runs the bounded review -> repair -> revalidate loop. Never throws: every failure mode (capture
 * failure, network failure, invalid model output, a repair that cannot be applied) is reported in
 * the returned result and through `progress`, never as an uncaught exception.
 */
export async function runHumanLensReview(options: HumanLensRunOptions): Promise<HumanLensRunResult> {
  const progress = options.progress ?? NULL_PROGRESS;
  const maxCycles = Math.min(options.maxCycles ?? HUMANLENS_LIMITS.maxRepairCycles, HUMANLENS_LIMITS.maxRepairCycles);
  const cycles: HumanLensCycleResult[] = [];
  let degradedOverall = false;
  let approval: HumanLensRunResult['approval'] = 'not-requested';

  progress.completePhase(); // advances to 'technical-validation' (the caller already built+validated the world)
  progress.completePhase(); // advances to 'humanlens-review'

  for (let cycle = 0; cycle < Math.max(1, maxCycles); cycle++) {
    if (options.signal?.aborted) {
      progress.error(new Error('Cancelled.'));
      return { ok: false, degraded: true, cycles, finalFindings: lastFindings(cycles), skippedReason: 'cancelled', approval };
    }

    // ---- 3. capture ----
    const captured = await options.capture({ worldId: options.worldId, views: DEFAULT_VIEWS, signal: options.signal ?? new AbortController().signal });
    if (!captured.ok || captured.images.length === 0) {
      degradedOverall = true;
      progress.completePhase(); // 'refining' is skipped — nothing to review
      progress.completePhase(); // 'final-review'
      progress.complete(true);
      return { ok: true, degraded: true, cycles, finalFindings: lastFindings(cycles), skippedReason: captured.ok ? 'no images produced' : captured.reason, approval };
    }

    // ---- 4. submit + validate ----
    const world = options.store.getState();
    const ctx = buildWorldContext(world);
    const body: HumanLensRequestBody = {
      prompt: options.prompt,
      requirements: options.requirements,
      world: { worldName: ctx.worldName, biome: ctx.biome, entityCount: ctx.entityCount, entities: ctx.entities },
      images: captured.images,
    };
    const result = await options.request(body, options.signal ?? new AbortController().signal);
    if (!result.ok) {
      degradedOverall = true;
      progress.completePhase();
      progress.completePhase();
      progress.complete(true);
      return { ok: true, degraded: true, cycles, finalFindings: lastFindings(cycles), skippedReason: `HumanLens request failed: ${result.message}`, approval };
    }
    const validated = validateHumanLensReview(result.reviewRaw);
    if (!validated.ok) {
      degradedOverall = true;
      progress.completePhase();
      progress.completePhase();
      progress.complete(true);
      return { ok: true, degraded: true, cycles, finalFindings: lastFindings(cycles), skippedReason: `HumanLens response failed validation: ${validated.errors.join('; ')}`, approval };
    }
    const review = validated.review;
    if (review.degraded) degradedOverall = true;
    for (const f of review.findings) {
      progress.addFinding({
        id: f.id,
        severity: f.severity,
        category: f.category,
        message: f.message,
        ...(f.repair ? { suggestedRepair: describeOperation(f.repair) } : {}),
      });
    }

    // ---- no repairable findings: nothing to do this cycle ----
    const repairable = review.findings.filter((f): f is HumanLensFinding & { repair: ProposalOperation } => f.repair !== undefined);
    if (repairable.length === 0) {
      cycles.push({ review, repairs: [], revalidation: revalidateLive(world) });
      break; // bounded refinement: no actionable repair means no further cycle can help either
    }

    // ---- 5. translate + (user-approved) apply through the SAME validated pipeline a normal Director edit uses ----
    progress.setPhaseProgress(0.3);
    const proposal: WorldProposal = { summary: `HumanLens repair cycle ${cycle + 1}: ${review.summary}`.slice(0, 280), operations: repairable.map((f) => f.repair) };
    const translation = translateProposal(world, proposal);

    // User-approval gate: HumanLens recommends, the user decides. Only ask when there is actually
    // something applicable to write; a batch that could not be applied anyway needs no dialog.
    let userDeclined = false;
    if (translation.applicable && options.approve) {
      const request: HumanLensApprovalRequest = {
        cycle: cycle + 1,
        summary: review.summary,
        repairs: repairable.map((f) => ({ findingId: f.id, category: f.category, severity: f.severity, message: f.message, action: describeOperation(f.repair) })),
      };
      let granted = false;
      try {
        granted = await options.approve(request);
      } catch {
        granted = false; // a failed/throwing approval UI is treated as "not approved", never as consent
      }
      if (granted) approval = 'approved';
      else {
        approval = 'declined';
        userDeclined = true;
        degradedOverall = true;
      }
    }

    let revalidation: LiveValidation;
    let dispatched = false;
    let dispatchReason: string | undefined;
    if (userDeclined) {
      // The user said no: nothing is written, the world is left exactly as it was.
      revalidation = revalidateLive(world);
    } else if (translation.applicable) {
      const outcome = applyTranslation(options.store, translation, { mode: 'live', kind: 'edit', ...(options.model ? { model: options.model } : {}) });
      dispatched = outcome.ok;
      if (!outcome.ok) {
        dispatchReason = outcome.reason;
        degradedOverall = true;
      }
      revalidation = outcome.ok ? revalidateLive(options.store.getState()) : revalidateLive(world);
    } else {
      // Not every operation's dry run was accepted: the batch is all-or-nothing (translate.ts),
      // so NOTHING in this cycle was dispatched, including operations whose own dry run passed.
      // Every repair in this cycle must therefore be reported as rejected, never "applied" —
      // reporting a per-operation dry-run pass as "applied" here would claim a change took effect
      // when dispatchBatch was never even called.
      revalidation = revalidateLive(world);
    }
    // `status` reflects whether the batch was actually dispatched to the store, not merely whether
    // this operation's own dry run passed: a dry-run pass on an operation whose sibling failed is
    // still a rejection, because translateProposal's all-or-nothing rule means it was never written.
    const repairs: RepairRecord[] = translation.outcomes.map((outcome, i) => {
      const finding = repairable[i]!;
      if (userDeclined) return { findingId: finding.id, operation: finding.repair, status: 'skipped' as const, reason: 'The user declined the recommended improvements.' };
      if (dispatched && outcome.status === 'accepted') return { findingId: finding.id, operation: finding.repair, status: 'applied' as const };
      const reason = outcome.status === 'rejected' ? outcome.reason : dispatchReason ?? 'Another operation in the same repair batch was rejected; nothing in this batch was applied.';
      return { findingId: finding.id, operation: finding.repair, status: 'rejected' as const, reason };
    });
    for (const r of repairs) progress.applyRepair({ findingId: r.findingId, action: describeOperation(r.operation), status: r.status === 'applied' ? 'completed' : 'failed' });
    cycles.push({ review, repairs, revalidation });

    // A declined batch ends the review: the user has said no, so further cycles cannot help.
    if (userDeclined) break;

    // ---- 7. stop early if revalidation is clean and no new repairable finding appeared ----
    if (revalidation.ok && repairs.every((r) => r.status === 'applied')) break;
  }

  progress.completePhase(); // 'final-review'
  progress.complete(degradedOverall);
  return { ok: true, degraded: degradedOverall, cycles, finalFindings: lastFindings(cycles), approval };
}

function lastFindings(cycles: readonly HumanLensCycleResult[]): readonly HumanLensFinding[] {
  return cycles.at(-1)?.review.findings ?? [];
}

function describeOperation(op: ProposalOperation): string {
  switch (op.op) {
    case 'add':
      return `Add ${op.name} (${op.archetype})`;
    case 'remove':
      return `Remove ${op.target}`;
    case 'rename':
      return `Rename ${op.target} to "${op.name}"`;
    case 'recolor':
      return `Recolor ${op.target} to ${op.palette}`;
    case 'glow':
      return `Set glow on ${op.target} to ${op.glow}`;
    case 'move':
      return `Move ${op.target} ${op.direction}`;
    case 'scale':
      return `Scale ${op.target} by ${op.factor}`;
    case 'show':
      return `Show ${op.target}`;
    case 'hide':
      return `Hide ${op.target}`;
  }
}

// ---------------------------------------------------------------- live-world revalidation

export interface LiveValidation {
  readonly ok: boolean;
  readonly issues: readonly string[];
}

/**
 * Lightweight geometry/collision/door-clearance check against the LIVE mutated World (not the
 * original WorldSpec: a repair changes the World, not the spec, and src/engine/validator.ts's
 * validateWorld takes a WorldSpec + its ArchitectureResult/CoordinatorResult, which a repair never
 * touches). Reuses the existing read-only queries (src/engine/worldQuery.ts) that edit.test.ts
 * already relies on, rather than inventing a second validator.
 */
export function revalidateLive(world: World): LiveValidation {
  const issues: string[] = [];
  const rooms = roomsOf(world);
  const openings = openingsOf(world);
  const footprints = footprintsOf(world);
  // Pairwise overlap among floor-level (non-elevated, non-flat) footprints.
  for (let i = 0; i < footprints.length; i++) {
    for (let j = i + 1; j < footprints.length; j++) {
      const a = footprints[i]!;
      const b = footprints[j]!;
      if (a.y0 > 0.9 || b.y0 > 0.9) continue; // wall-mounted/ceiling items do not collide at floor level
      if (!(a.y0 < b.y1 && a.y1 > b.y0)) continue;
      const overlap = a.x0 < b.x1 - 0.03 && a.x1 > b.x0 + 0.03 && a.z0 < b.z1 - 0.03 && a.z1 > b.z0 + 0.03;
      if (overlap) issues.push(`${a.id} overlaps ${b.id}`);
    }
  }
  // Doors and archways must stay clear of furniture.
  for (const o of openings) {
    if (o.kind !== 'door' && o.kind !== 'archway') continue;
    const half = o.width / 2 + 0.3;
    for (const f of footprints) {
      if (f.y0 > 0.9) continue;
      const near = Math.abs(f.x0 + (f.x1 - f.x0) / 2 - o.x) < half && Math.abs(f.z0 + (f.z1 - f.z0) / 2 - o.z) < half;
      if (near) issues.push(`${f.id} may block the ${o.kind} at (${o.x.toFixed(1)}, ${o.z.toFixed(1)})`);
    }
  }
  // Every room must still have at least one entity (a repair that removed everything from a room is suspect).
  for (const r of rooms) {
    const hasAny = footprints.some((f) => f.x0 < r.x1 && f.x1 > r.x0 && f.z0 < r.z1 && f.z1 > r.z0);
    void hasAny; // informational only: an empty room is not itself an error (it may be an entry/corridor)
  }
  return { ok: issues.length === 0, issues };
}
