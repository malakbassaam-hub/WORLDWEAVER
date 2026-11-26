/**
 * HumanLens: the Evaluator-Optimizer stage (approved methodology E).
 *
 * HumanLens looks at rendered images of a just-built world and reports structured findings: what
 * is wrong, where, how confident, and what to do about it. It never edits the world directly. Every
 * finding that leads to a repair is translated into an ordinary `ProposalOperation` (the same
 * operation type the Director already uses for user edits) and applied through the existing
 * validated pipeline (src/director/validate.ts -> src/director/translate.ts -> apply.ts). This is
 * the explicit "no arbitrary generated JavaScript, no untrusted model instructions" requirement:
 * a finding can only ever request one of the operations WORLDWEAVER already knows how to validate,
 * reject, or apply atomically.
 *
 * Model output (both the findings and any proposal text inside them) is untrusted exactly like a
 * Director proposal: strict shape validation here, every operation re-validated by the existing
 * schema validator before it is ever applied.
 */
import type { ProposalOperation } from './schema';
import { validateProposal } from './validate';

export const HUMANLENS_CATEGORIES = ['geometry', 'accessibility', 'aesthetics', 'performance', 'coherence', 'semantic'] as const;
export type HumanLensCategory = (typeof HUMANLENS_CATEGORIES)[number];

export const HUMANLENS_SEVERITIES = ['info', 'warning', 'critical'] as const;
export type HumanLensSeverity = (typeof HUMANLENS_SEVERITIES)[number];

export const HUMANLENS_LIMITS = {
  maxFindings: 12,
  maxMessageLength: 220,
  maxRawBytes: 32 * 1024,
  /** Bounded refinement: at most this many review -> repair -> revalidate cycles per world. */
  maxRepairCycles: 2,
} as const;

/**
 * One finding from the visual/spatial/design/semantic review. `evidence` names what was actually
 * seen (a specific ref, room or element), never a generic aesthetic complaint with nothing
 * actionable attached — a finding without `affectedRef` or `affectedRoom` cannot be auto-repaired
 * and is reported to the user as information only.
 */
export interface HumanLensFinding {
  readonly id: string;
  readonly category: HumanLensCategory;
  readonly severity: HumanLensSeverity;
  readonly message: string;
  /** What was actually observed, in plain words (not a generic verdict). */
  readonly evidence: string;
  readonly affectedRef?: string;
  readonly affectedRoom?: string;
  /** The user requirement this finding relates to, when it does (ties the finding back to intent). */
  readonly relatedRequirement?: string;
  readonly confidence: number;
  /** How a human or a later pass could check the repair worked. */
  readonly verification: string;
  /** Present only when the finding can become one validated repair operation. */
  readonly repair?: ProposalOperation;
}

export interface HumanLensReview {
  readonly findings: readonly HumanLensFinding[];
  /** Short overall verdict in plain words, always present even when findings is empty. */
  readonly summary: string;
  /** True when the review itself was degraded (fewer views than requested, a timeout on one view). */
  readonly degraded: boolean;
}

// ---------------------------------------------------------------- Gemini responseSchema

export const HUMANLENS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'One or two sentences: overall verdict.' },
    degraded: { type: 'boolean' },
    findings: {
      type: 'array',
      description: `At most ${HUMANLENS_LIMITS.maxFindings} findings. Each must point at something specific and actionable; do not report generic aesthetic opinions with nothing to act on.`,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          category: { type: 'string', enum: [...HUMANLENS_CATEGORIES] },
          severity: { type: 'string', enum: [...HUMANLENS_SEVERITIES] },
          message: { type: 'string' },
          evidence: { type: 'string', description: 'What was actually seen in the image(s), specifically.' },
          affectedRef: { type: 'string', description: 'Entity ref from the world context, e.g. e7, if the finding is about one entity.' },
          affectedRoom: { type: 'string', description: 'Room label, if the finding is about a room or architecture.' },
          relatedRequirement: { type: 'string', description: 'The original user requirement this relates to, if any.' },
          confidence: { type: 'number', description: '0 to 1.' },
          verification: { type: 'string', description: 'How to check the repair worked.' },
        },
        required: ['id', 'category', 'severity', 'message', 'evidence', 'confidence', 'verification'],
      },
    },
  },
  required: ['summary', 'degraded', 'findings'],
} as const;

// ---------------------------------------------------------------- strict validation

export type HumanLensValidation = { readonly ok: true; readonly review: HumanLensReview } | { readonly ok: false; readonly errors: readonly string[] };

const UNSAFE_CHARS = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u2028\u2029\ufeff]/;
const REF_PATTERN = /^e[1-9][0-9]{0,3}$/;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  if (UNSAFE_CHARS.test(value)) return null;
  const t = value.normalize('NFC').trim();
  if (t.length === 0 || t.length > max) return null;
  return t;
}

/**
 * Strict validation for raw HumanLens model output. Model output is untrusted exactly like a
 * Director proposal: unknown shapes are rejected, not repaired; any `repair` operation embedded in
 * a finding is re-validated through the EXISTING proposal operation validator (validateProposal),
 * so a finding can never smuggle in an operation shape the rest of the system does not already
 * know how to check and apply. This is the one path a "repair" can reach the world through.
 */
export function validateHumanLensReview(input: unknown): HumanLensValidation {
  const errors: string[] = [];
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['Response must be a JSON object.'] };
  const obj = input as Record<string, unknown>;
  const allowedKeys = new Set(['summary', 'degraded', 'findings']);
  for (const k of Object.keys(obj)) if (!allowedKeys.has(k)) errors.push(`Unknown property "${k}".`);
  const summary = cleanText(obj.summary, 400);
  if (summary === null) errors.push('summary must be non-empty text.');
  if (typeof obj.degraded !== 'boolean') errors.push('degraded must be a boolean.');
  if (!Array.isArray(obj.findings)) {
    errors.push('findings must be an array.');
    return { ok: false, errors };
  }
  if (obj.findings.length > HUMANLENS_LIMITS.maxFindings) errors.push(`findings has ${obj.findings.length} items; the limit is ${HUMANLENS_LIMITS.maxFindings}.`);
  const findings: HumanLensFinding[] = [];
  obj.findings.slice(0, HUMANLENS_LIMITS.maxFindings).forEach((raw, i) => {
    const f = validateFinding(raw, i, errors);
    if (f) findings.push(f);
  });
  if (errors.length > 0 || summary === null) return { ok: false, errors };
  return { ok: true, review: { summary, degraded: obj.degraded === true, findings } };
}

function validateFinding(raw: unknown, index: number, errors: string[]): HumanLensFinding | null {
  const path = `findings[${index}]`;
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push(`${path} must be an object.`);
    return null;
  }
  const f = raw as Record<string, unknown>;
  const allowed = new Set(['id', 'category', 'severity', 'message', 'evidence', 'affectedRef', 'affectedRoom', 'relatedRequirement', 'confidence', 'verification', 'repair']);
  for (const k of Object.keys(f)) if (!allowed.has(k)) errors.push(`${path}.${k} is not allowed.`);
  const id = cleanText(f.id, 40);
  const category = typeof f.category === 'string' && (HUMANLENS_CATEGORIES as readonly string[]).includes(f.category) ? (f.category as HumanLensCategory) : null;
  const severity = typeof f.severity === 'string' && (HUMANLENS_SEVERITIES as readonly string[]).includes(f.severity) ? (f.severity as HumanLensSeverity) : null;
  const message = cleanText(f.message, HUMANLENS_LIMITS.maxMessageLength);
  const evidence = cleanText(f.evidence, HUMANLENS_LIMITS.maxMessageLength);
  const verification = cleanText(f.verification, HUMANLENS_LIMITS.maxMessageLength);
  const confidence = typeof f.confidence === 'number' && Number.isFinite(f.confidence) && f.confidence >= 0 && f.confidence <= 1 ? f.confidence : null;
  if (!id) errors.push(`${path}.id must be short non-empty text.`);
  if (!category) errors.push(`${path}.category must be one of ${HUMANLENS_CATEGORIES.join(', ')}.`);
  if (!severity) errors.push(`${path}.severity must be one of ${HUMANLENS_SEVERITIES.join(', ')}.`);
  if (!message) errors.push(`${path}.message is required.`);
  if (!evidence) errors.push(`${path}.evidence is required.`);
  if (!verification) errors.push(`${path}.verification is required.`);
  if (confidence === null) errors.push(`${path}.confidence must be a number between 0 and 1.`);
  const affectedRef = f.affectedRef === undefined ? undefined : typeof f.affectedRef === 'string' && REF_PATTERN.test(f.affectedRef) ? f.affectedRef : null;
  if (f.affectedRef !== undefined && affectedRef === null) errors.push(`${path}.affectedRef must be an entity ref like "e7".`);
  const affectedRoom = f.affectedRoom === undefined ? undefined : cleanText(f.affectedRoom, 80);
  if (f.affectedRoom !== undefined && affectedRoom === null) errors.push(`${path}.affectedRoom must be short text.`);
  const relatedRequirement = f.relatedRequirement === undefined ? undefined : cleanText(f.relatedRequirement, 200);
  if (f.relatedRequirement !== undefined && relatedRequirement === null) errors.push(`${path}.relatedRequirement must be short text.`);

  let repair: ProposalOperation | undefined;
  if (f.repair !== undefined) {
    // Delegate to the existing, battle-tested operation validator by wrapping the single operation
    // in a minimal synthetic proposal. Any shape the Director itself could not apply is rejected
    // here exactly the same way.
    const synthetic = validateProposal({ summary: 'repair', operations: [f.repair] });
    if (!synthetic.ok || synthetic.proposal.operations.length !== 1) {
      errors.push(`${path}.repair is not a valid operation.`);
    } else {
      repair = synthetic.proposal.operations[0];
    }
  }

  if (!id || !category || !severity || !message || !evidence || !verification || confidence === null) return null;
  if (f.affectedRef !== undefined && affectedRef === null) return null;
  if (f.affectedRoom !== undefined && affectedRoom === null) return null;
  if (f.relatedRequirement !== undefined && relatedRequirement === null) return null;
  if (f.repair !== undefined && repair === undefined) return null;
  return {
    id,
    category,
    severity,
    message,
    evidence,
    confidence,
    verification,
    ...(affectedRef ? { affectedRef } : {}),
    ...(affectedRoom ? { affectedRoom } : {}),
    ...(relatedRequirement ? { relatedRequirement } : {}),
    ...(repair ? { repair } : {}),
  };
}
