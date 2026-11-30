/**
 * WORLDWEAVER Director proxy — a plain Node.js (24) HTTP handler.
 *
 *   GET  /api/director/health   configuration diagnostics (never secrets)
 *   POST /api/director          { mode, prompt, world } → validated proposal text
 *
 * Security properties:
 * - The Gemini key lives only in server memory (config closure) and is sent
 *   upstream only in the x-goog-api-key header. It is never logged, returned,
 *   or put in a URL.
 * - Localhost-only Host, same-origin Origin, Sec-Fetch-Site checks (also
 *   protects against DNS rebinding and cross-site requests).
 * - Strict request validation and size limits; one request at a time; at
 *   least `minIntervalMs` between live upstream calls; upstream timeout; bounded
 *   retry (DIRECTOR_MAX_ATTEMPTS, default 3) for transient 5xx/network
 *   failures only, each attempt counted for call spacing.
 * - Model output is validated server-side before the browser sees it, and
 *   the browser validates again.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parseProposalText, unsupportedReply, type ValidationIssue } from '../../src/director/validate';
import type { DirectorConfig, DirectorMode } from './config';
import { callGeminiWithRetry, type FetchLike, type RetriedResult, type UpstreamErrorCode } from './gemini';
import { buildGeminiBody } from './prompt';
import { RECORDINGS, selectRecording, SIMULATED_BODIES, simulatedError } from './recordings';
import { REQUEST_LIMITS, validateDirectorRequest, type DirectorRequest } from './request';
import { CHARACTER_PATH, buildCharacterGeminiBody, checkCharacterText, validateCharacterRequest } from './character';
import { HUMANLENS_PATH, HUMANLENS_REQUEST_LIMITS, buildHumanLensGeminiBody, checkHumanLensText, validateHumanLensRequest } from './humanlens';
import { SCENE_PATH, buildSceneGeminiBody, checkSceneText, validateSceneRequest } from './scene';
import { IMAGE_SCENE_PATH, IMAGE_SCENE_LIMITS, buildImageSceneGeminiBody, checkImageSceneText, validateImageSceneRequest } from './imageScene';
import { IMAGE_WORLD_PATH, IMAGE_WORLD_LIMITS, buildImageWorldGeminiBody, checkImageWorldText, validateImageWorldRequest } from './imageWorld';
import { WORLDGEN_PATH, buildWorldgenGeminiBody, checkInterpretationText, validateWorldgenRequest } from './worldgen';

export const DIRECTOR_PATH = '/api/director';
export const HEALTH_PATH = '/api/director/health';
export const MAX_REPORTED_ISSUES = 10;

export type ProxyErrorCode =
  | UpstreamErrorCode
  | 'BAD_REQUEST'
  | 'FORBIDDEN_ORIGIN'
  | 'METHOD_NOT_ALLOWED'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'TOO_LARGE'
  | 'SUPERSEDED'
  | 'LOCAL_RATE_LIMITED'
  | 'INVALID_PROPOSAL'
  | 'UNSUPPORTED'
  | 'INVALID_INTERPRETATION'
  | 'NOT_LIVE'
  | 'NOT_FOUND';

export interface ProxySuccess {
  readonly ok: true;
  readonly mode: DirectorMode;
  readonly requestId: string;
  readonly text: string;
  readonly model?: string;
  readonly finishReason?: string;
  readonly recordingId?: string;
  readonly recordingLabel?: string;
}

export interface ProxyFailure {
  readonly ok: false;
  readonly mode: DirectorMode;
  readonly requestId: string;
  readonly code: ProxyErrorCode;
  readonly message: string;
  readonly retryAfterSec?: number;
  readonly issues?: readonly ValidationIssue[];
  /** Upstream attempts made (live mode). */
  readonly attempts?: number;
  /** Google's error status (e.g. "UNAVAILABLE"), sanitized. */
  readonly upstreamStatus?: string;
  /** Google's error message, sanitized (no key, no control characters, at most 200 chars). */
  readonly detail?: string;
}

export interface HealthReport {
  readonly ok: true;
  readonly service: 'worldweaver-director';
  readonly mode: DirectorMode;
  readonly modeReason: string;
  readonly model: string;
  readonly keyConfigured: boolean;
  /** World Morph requests accepted (DIRECTOR_MORPH=1). Off by default. */
  readonly morphEnabled: boolean;
  /** True only when live requests can actually be made. */
  readonly liveReady: boolean;
  readonly recordings: number;
  readonly limits: { readonly maxPromptChars: number; readonly maxBodyBytes: number; readonly minIntervalSec: number; readonly timeoutSec: number };
}

export interface DirectorLogger {
  info(record: Readonly<Record<string, string | number | boolean>>): void;
}

export interface HandlerOptions {
  readonly config: DirectorConfig;
  readonly fetchImpl?: FetchLike;
  readonly logger?: DirectorLogger;
  readonly now?: () => number;
  /** Retry backoff wait; injected by tests. Must resolve early when the signal aborts. */
  readonly sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

type Next = (error?: unknown) => void;
export type DirectorHandler = (req: IncomingMessage, res: ServerResponse, next?: Next) => void;

const LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Sanitized upstream diagnostics for the browser response (never the raw upstream body). */
function upstreamExtras(r: RetriedResult & { ok: false }): { retryAfterSec?: number; attempts: number; upstreamStatus?: string; detail?: string } {
  return {
    attempts: r.attempts,
    ...(r.retryAfterSec !== undefined ? { retryAfterSec: r.retryAfterSec } : {}),
    ...(r.upstreamStatus ? { upstreamStatus: r.upstreamStatus } : {}),
    ...(r.detail ? { detail: r.detail } : {}),
  };
}

/** Log fields: attempt count and Google's status code only (no message text, no prompt). */
function logExtras(e: { attempts?: number; upstreamStatus?: string }): Record<string, string | number> {
  return { ...(e.attempts !== undefined ? { attempts: e.attempts } : {}), ...(e.upstreamStatus ? { upstreamStatus: e.upstreamStatus } : {}) };
}

const STATUS: Readonly<Record<ProxyErrorCode, number>> = {
  BAD_REQUEST: 400,
  FORBIDDEN_ORIGIN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  SUPERSEDED: 409,
  TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  BLOCKED_SAFETY: 422,
  LOCAL_RATE_LIMITED: 429,
  RATE_LIMITED: 429,
  NO_KEY: 503,
  AUTH: 502,
  MODEL_NOT_FOUND: 502,
  UPSTREAM_BAD_REQUEST: 502,
  UPSTREAM: 502,
  NETWORK: 502,
  TRUNCATED: 502,
  EMPTY: 502,
  INVALID_PROPOSAL: 502,
  UNSUPPORTED: 422,
  INVALID_INTERPRETATION: 502,
  NOT_LIVE: 503,
  TIMEOUT: 504,
  CANCELLED: 499,
};

export const defaultLogger: DirectorLogger = {
  info: (record) => console.info(`[director] ${JSON.stringify(record)}`),
};

export function createDirectorHandler(options: HandlerOptions): DirectorHandler {
  const { config } = options;
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const logger = options.logger ?? defaultLogger;
  const now = options.now ?? Date.now;
  const sleep = options.sleep;
  /**
   * At most one request runs. A new request SUPERSEDES the running one: the
   * UI sends one request at a time, so a new one means the old was abandoned
   * (cancelled, or the page reloaded) even if its socket close has not been
   * processed yet. The old request is aborted (stopping any upstream call) and
   * answered with 409 SUPERSEDED if its client is still connected.
   */
  let current: { readonly abort: AbortController; superseded: boolean } | null = null;
  /** World Generator requests have their own slot, so they never cancel a Director request. */
  let currentWorldgen: { readonly abort: AbortController; superseded: boolean } | null = null;
  let currentScene: { readonly abort: AbortController; superseded: boolean } | null = null;
  let currentImageScene: { readonly abort: AbortController; superseded: boolean } | null = null;
  let currentImageWorld: { readonly abort: AbortController; superseded: boolean } | null = null;
  let currentCharacter: { readonly abort: AbortController; superseded: boolean } | null = null;
  let currentHumanLens: { readonly abort: AbortController; superseded: boolean } | null = null;
  /** Shared by Director and World Generator: the live-call spacing protects one quota. */
  let lastUpstreamAt = Number.NEGATIVE_INFINITY;

  const health = (): HealthReport => ({
    ok: true,
    service: 'worldweaver-director',
    mode: config.mode,
    modeReason: config.modeReason,
    model: config.model,
    keyConfigured: config.keyConfigured,
    morphEnabled: config.morphEnabled,
    liveReady: config.mode === 'live' && config.keyConfigured,
    recordings: RECORDINGS.length,
    limits: {
      maxPromptChars: REQUEST_LIMITS.maxPromptChars,
      maxBodyBytes: REQUEST_LIMITS.maxBodyBytes,
      minIntervalSec: Math.ceil(config.minIntervalMs / 1000),
      timeoutSec: Math.ceil(config.timeoutMs / 1000),
    },
  });

  return (req, res, next) => {
    const path = (req.url ?? '/').split('?')[0] ?? '/';
    if (path !== DIRECTOR_PATH && !path.startsWith(`${DIRECTOR_PATH}/`)) {
      if (next) next();
      else sendJson(res, 404, { ok: false, code: 'NOT_FOUND', message: 'Not found.' });
      return;
    }
    void handle(req, res, path).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, code: 'UPSTREAM', message: 'Internal Director error.' });
    });
  };

  async function handle(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const requestId = randomUUID();
    const started = now();
    const fail = (code: ProxyErrorCode, message: string, extra: Partial<ProxyFailure> = {}, log: Record<string, string | number | boolean> = {}) => {
      const body: ProxyFailure = { ok: false, mode: config.mode, requestId, code, message, ...extra };
      if (code !== 'CANCELLED' && !res.writableEnded && !res.destroyed) sendJson(res, STATUS[code], body, code === 'METHOD_NOT_ALLOWED' ? { allow: path === HEALTH_PATH ? 'GET' : 'POST' } : {});
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: STATUS[code], code, ms: now() - started, ...log });
    };

    const origin = checkOrigin(req);
    if (origin) return fail('FORBIDDEN_ORIGIN', origin);

    if (path === HEALTH_PATH) {
      if (req.method !== 'GET') return fail('METHOD_NOT_ALLOWED', 'Use GET for the health check.');
      sendJson(res, 200, health());
      return;
    }
    if (path !== DIRECTOR_PATH && path !== WORLDGEN_PATH && path !== CHARACTER_PATH && path !== SCENE_PATH && path !== HUMANLENS_PATH && path !== IMAGE_SCENE_PATH && path !== IMAGE_WORLD_PATH) return fail('NOT_FOUND', 'Unknown Director endpoint.');
    if (req.method !== 'POST') return fail('METHOD_NOT_ALLOWED', path === WORLDGEN_PATH ? 'Use POST to request an interpretation.' : 'Use POST to request a proposal.');
    const type = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase();
    if (type !== 'application/json') return fail('UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
    if (path === WORLDGEN_PATH) return handleWorldgen(req, res, requestId, started, fail);
    if (path === SCENE_PATH) return handleScene(req, res, requestId, started, fail);
    if (path === IMAGE_SCENE_PATH) return handleImageScene(req, res, requestId, started, fail);
    if (path === IMAGE_WORLD_PATH) return handleImageWorld(req, res, requestId, started, fail);
    if (path === CHARACTER_PATH) return handleCharacter(req, res, requestId, started, fail);
    if (path === HUMANLENS_PATH) return handleHumanLens(req, res, requestId, started, fail);

    const body = await readBody(req, REQUEST_LIMITS.maxBodyBytes);
    if (!body.ok) return fail(body.code, body.message);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch {
      return fail('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const valid = validateDirectorRequest(parsed, { allowMorph: config.morphEnabled });
    if (!valid.ok) return fail('BAD_REQUEST', valid.message);
    const request = valid.request;
    const logBase = { promptChars: request.prompt.length, entities: request.world.entityCount, task: request.mode };

    // Quota protection first: the spacing rule applies even when superseding.
    if (config.mode === 'live') {
      const wait = lastUpstreamAt + config.minIntervalMs - now();
      if (wait > 0) {
        return fail('LOCAL_RATE_LIMITED', 'Please wait before sending another live request.', { retryAfterSec: Math.ceil(wait / 1000) }, logBase);
      }
    }

    if (current) {
      current.superseded = true;
      current.abort.abort();
    }
    // Cancel work if the browser goes away (Cancel button, navigation) or a newer request arrives.
    const mine = { abort: new AbortController(), superseded: false };
    current = mine;
    const onClose = () => {
      if (!res.writableEnded) mine.abort.abort();
    };
    res.on('close', onClose);
    try {
      const outcome = config.mode === 'live' ? await live(request, mine.abort.signal) : await recorded(request, mine.abort.signal);
      if (!outcome.ok) {
        if (outcome.code === 'CANCELLED' && mine.superseded) return fail('SUPERSEDED', 'A newer Director request replaced this one.', {}, logBase);
        const { code: _c, message: _m, ok: _o, ...extra } = outcome;
        return fail(outcome.code, outcome.message, extra, { ...logBase, ...logExtras(extra) });
      }
      if (mine.superseded) return fail('SUPERSEDED', 'A newer Director request replaced this one.', {}, logBase);

      const checked = parseProposalText(outcome.text);
      if (!checked.ok) {
        // An empty operations list is the model saying the request cannot be done
        // (prompt.ts tells it to). Report that honestly instead of "invalid".
        const why = unsupportedReply(outcome.text, checked.errors);
        if (why !== null) {
          return fail('UNSUPPORTED', `The Director cannot do this yet. Nothing was changed. The model said: ${why}`, {}, { ...logBase, ...(outcome.recordingId ? { recordingId: outcome.recordingId } : {}) });
        }
        return fail('INVALID_PROPOSAL', 'The proposal did not pass validation.', { issues: checked.errors.slice(0, MAX_REPORTED_ISSUES) }, {
          ...logBase,
          issues: checked.errors.length,
          ...(outcome.recordingId ? { recordingId: outcome.recordingId } : {}),
        });
      }
      const success: ProxySuccess = { ok: true, mode: config.mode, requestId, text: outcome.text, ...outcome.extra };
      if (!res.writableEnded && !res.destroyed) sendJson(res, 200, success);
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: 200, ms: now() - started, operations: checked.proposal.operations.length, ...logBase, ...(outcome.recordingId ? { recordingId: outcome.recordingId } : {}) });
    } finally {
      if (current === mine) current = null;
      res.off('close', onClose);
    }
  }

  type Fail = (code: ProxyErrorCode, message: string, extra?: Partial<ProxyFailure>, log?: Record<string, string | number | boolean>) => void;

  /** POST /api/director/worldgen: Gemini interprets a description; the browser plans the layout. */
  async function handleWorldgen(req: IncomingMessage, res: ServerResponse, requestId: string, started: number, fail: Fail): Promise<void> {
    const body = await readBody(req, REQUEST_LIMITS.maxBodyBytes);
    if (!body.ok) return fail(body.code, body.message);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch {
      return fail('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const valid = validateWorldgenRequest(parsed);
    if (!valid.ok) return fail('BAD_REQUEST', valid.message);
    const logBase = { endpoint: 'worldgen', promptChars: valid.request.prompt.length };

    // Recorded mode never answers with AI output.
    if (config.mode !== 'live') {
      return fail('NOT_LIVE', 'Live Gemini is not configured on this server, so no AI interpretation is available.', {}, logBase);
    }
    if (!config.keyConfigured) return fail('NO_KEY', 'Live mode needs GEMINI_API_KEY in the server environment.', {}, logBase);
    const wait = lastUpstreamAt + config.minIntervalMs - now();
    if (wait > 0) return fail('LOCAL_RATE_LIMITED', 'Please wait before sending another live request.', { retryAfterSec: Math.ceil(wait / 1000) }, logBase);

    if (currentWorldgen) {
      currentWorldgen.superseded = true;
      currentWorldgen.abort.abort();
    }
    const mine = { abort: new AbortController(), superseded: false };
    currentWorldgen = mine;
    const onClose = () => {
      if (!res.writableEnded) mine.abort.abort();
    };
    res.on('close', onClose);
    try {
      // Every attempt (including retries and failures) counts for call spacing.
      const result = await callGeminiWithRetry(config, buildWorldgenGeminiBody(valid.request), { fetchImpl, signal: mine.abort.signal, onAttempt: () => (lastUpstreamAt = now()), ...(sleep ? { sleep } : {}) });
      if (mine.superseded) return fail('SUPERSEDED', 'A newer World Generator request replaced this one.', {}, logBase);
      if (!result.ok) {
        const extra = upstreamExtras(result);
        return fail(result.code, result.message, extra, { ...logBase, ...logExtras(extra) });
      }
      const checked = checkInterpretationText(result.text);
      if (!checked.ok) {
        return fail('INVALID_INTERPRETATION', 'The Gemini interpretation did not pass validation.', { issues: checked.issues }, { ...logBase, issues: checked.issues.length });
      }
      const success = { ok: true, mode: config.mode, requestId, interpretation: checked.interpretation, model: result.modelVersion ?? config.model, finishReason: result.finishReason };
      if (!res.writableEnded && !res.destroyed) sendJson(res, 200, success);
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: 200, ms: now() - started, ...logBase });
    } finally {
      if (currentWorldgen === mine) currentWorldgen = null;
      res.off('close', onClose);
    }
  }

  /** POST /api/director/scene: Gemini plans a realistic scene from the asset catalog; the browser lays it out. */
  async function handleScene(req: IncomingMessage, res: ServerResponse, requestId: string, started: number, fail: Fail): Promise<void> {
    const body = await readBody(req, REQUEST_LIMITS.maxBodyBytes);
    if (!body.ok) return fail(body.code, body.message);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch {
      return fail('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const valid = validateSceneRequest(parsed);
    if (!valid.ok) return fail('BAD_REQUEST', valid.message);
    const logBase = { endpoint: 'scene', promptChars: valid.request.prompt.length };
    if (config.mode !== 'live') return fail('NOT_LIVE', 'Live Gemini is not configured on this server, so no AI scene plan is available.', {}, logBase);
    if (!config.keyConfigured) return fail('NO_KEY', 'Live mode needs GEMINI_API_KEY in the server environment.', {}, logBase);
    const wait = lastUpstreamAt + config.minIntervalMs - now();
    if (wait > 0) return fail('LOCAL_RATE_LIMITED', 'Please wait before sending another live request.', { retryAfterSec: Math.ceil(wait / 1000) }, logBase);
    if (currentScene) {
      currentScene.superseded = true;
      currentScene.abort.abort();
    }
    const mine = { abort: new AbortController(), superseded: false };
    currentScene = mine;
    const onClose = () => {
      if (!res.writableEnded) mine.abort.abort();
    };
    res.on('close', onClose);
    try {
      const result = await callGeminiWithRetry(config, buildSceneGeminiBody(valid.request), { fetchImpl, signal: mine.abort.signal, onAttempt: () => (lastUpstreamAt = now()), ...(sleep ? { sleep } : {}) });
      if (mine.superseded) return fail('SUPERSEDED', 'A newer scene request replaced this one.', {}, logBase);
      if (!result.ok) {
        const extra = upstreamExtras(result);
        return fail(result.code, result.message, extra, { ...logBase, ...logExtras(extra) });
      }
      const checked = checkSceneText(result.text);
      if (!checked.ok) return fail('INVALID_INTERPRETATION', 'The Gemini scene plan did not pass validation.', { issues: checked.issues }, { ...logBase, issues: checked.issues.length });
      const success = { ok: true, mode: config.mode, requestId, plan: checked.plan, warnings: checked.warnings, model: result.modelVersion ?? config.model, finishReason: result.finishReason };
      if (!res.writableEnded && !res.destroyed) sendJson(res, 200, success);
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: 200, ms: now() - started, ...logBase });
    } finally {
      if (currentScene === mine) currentScene = null;
      res.off('close', onClose);
    }
  }

  /** POST /api/director/image-scene: Gemini plans a realistic scene FROM AN UPLOADED IMAGE, using the same catalog and schema as /scene. */
  async function handleImageScene(req: IncomingMessage, res: ServerResponse, requestId: string, started: number, fail: Fail): Promise<void> {
    const body = await readBody(req, IMAGE_SCENE_LIMITS.maxBodyBytes);
    if (!body.ok) return fail(body.code, body.message);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch {
      return fail('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const valid = validateImageSceneRequest(parsed);
    if (!valid.ok) return fail('BAD_REQUEST', valid.message);
    const logBase = { endpoint: 'image-scene', promptChars: valid.request.prompt.length, imageBytes: valid.request.image.data.length };
    if (config.mode !== 'live') return fail('NOT_LIVE', 'Live Gemini is not configured on this server, so no AI scene plan is available.', {}, logBase);
    if (!config.keyConfigured) return fail('NO_KEY', 'Live mode needs GEMINI_API_KEY in the server environment.', {}, logBase);
    const wait = lastUpstreamAt + config.minIntervalMs - now();
    if (wait > 0) return fail('LOCAL_RATE_LIMITED', 'Please wait before sending another live request.', { retryAfterSec: Math.ceil(wait / 1000) }, logBase);
    if (currentImageScene) {
      currentImageScene.superseded = true;
      currentImageScene.abort.abort();
    }
    const mine = { abort: new AbortController(), superseded: false };
    currentImageScene = mine;
    const onClose = () => {
      if (!res.writableEnded) mine.abort.abort();
    };
    res.on('close', onClose);
    try {
      const result = await callGeminiWithRetry(config, buildImageSceneGeminiBody(valid.request), { fetchImpl, signal: mine.abort.signal, onAttempt: () => (lastUpstreamAt = now()), ...(sleep ? { sleep } : {}) });
      if (mine.superseded) return fail('SUPERSEDED', 'A newer image-guided request replaced this one.', {}, logBase);
      if (!result.ok) {
        const extra = upstreamExtras(result);
        return fail(result.code, result.message, extra, { ...logBase, ...logExtras(extra) });
      }
      const checked = checkImageSceneText(result.text);
      if (!checked.ok) return fail('INVALID_INTERPRETATION', 'The Gemini scene plan did not pass validation.', { issues: checked.issues }, { ...logBase, issues: checked.issues.length });
      const success = { ok: true, mode: config.mode, requestId, plan: checked.plan, warnings: checked.warnings, model: result.modelVersion ?? config.model, finishReason: result.finishReason };
      if (!res.writableEnded && !res.destroyed) sendJson(res, 200, success);
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: 200, ms: now() - started, ...logBase });
    } finally {
      if (currentImageScene === mine) currentImageScene = null;
      res.off('close', onClose);
    }
  }

  /**
   * POST /api/director/image-world: Gemini interprets an uploaded image into a
   * WorldGen Interpretation (castle/island/forest...), so the client builds a real
   * WorldGen world instead of a residential SceneKit template. Live only; the
   * reply is strictly validated against the closed concept vocabulary.
   */
  async function handleImageWorld(req: IncomingMessage, res: ServerResponse, requestId: string, started: number, fail: Fail): Promise<void> {
    const body = await readBody(req, IMAGE_WORLD_LIMITS.maxBodyBytes);
    if (!body.ok) return fail(body.code, body.message);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch {
      return fail('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const valid = validateImageWorldRequest(parsed);
    if (!valid.ok) return fail('BAD_REQUEST', valid.message);
    const logBase = { endpoint: 'image-world', promptChars: valid.request.prompt.length, imageBytes: valid.request.image.data.length };
    if (config.mode !== 'live') return fail('NOT_LIVE', 'Live Gemini is not configured on this server, so an image cannot be interpreted.', {}, logBase);
    if (!config.keyConfigured) return fail('NO_KEY', 'Live mode needs GEMINI_API_KEY in the server environment.', {}, logBase);
    const wait = lastUpstreamAt + config.minIntervalMs - now();
    if (wait > 0) return fail('LOCAL_RATE_LIMITED', 'Please wait before sending another live request.', { retryAfterSec: Math.ceil(wait / 1000) }, logBase);
    if (currentImageWorld) {
      currentImageWorld.superseded = true;
      currentImageWorld.abort.abort();
    }
    const mine = { abort: new AbortController(), superseded: false };
    currentImageWorld = mine;
    const onClose = () => {
      if (!res.writableEnded) mine.abort.abort();
    };
    res.on('close', onClose);
    try {
      const result = await callGeminiWithRetry(config, buildImageWorldGeminiBody(valid.request), { fetchImpl, signal: mine.abort.signal, onAttempt: () => (lastUpstreamAt = now()), ...(sleep ? { sleep } : {}) });
      if (mine.superseded) return fail('SUPERSEDED', 'A newer image-guided request replaced this one.', {}, logBase);
      if (!result.ok) {
        const extra = upstreamExtras(result);
        return fail(result.code, result.message, extra, { ...logBase, ...logExtras(extra) });
      }
      const checked = checkImageWorldText(result.text);
      if (!checked.ok) return fail('INVALID_INTERPRETATION', `The Gemini world interpretation did not pass validation: ${checked.issues[0] ?? 'unknown'}`, {}, { ...logBase, issues: checked.issues.length });
      const success = { ok: true, mode: config.mode, requestId, interpretation: checked.interpretation, warnings: checked.warnings, model: result.modelVersion ?? config.model, finishReason: result.finishReason };
      if (!res.writableEnded && !res.destroyed) sendJson(res, 200, success);
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: 200, ms: now() - started, ...logBase });
    } finally {
      if (currentImageWorld === mine) currentImageWorld = null;
      res.off('close', onClose);
    }
  }

  /**
   * POST /api/director/character: one Living Character turn (live only). Memories
   * come from the browser's Causal Ledger; a proposal in the reply is validated
   * here and again in the browser, and applied only after user review.
   */
  async function handleCharacter(req: IncomingMessage, res: ServerResponse, requestId: string, started: number, fail: Fail): Promise<void> {
    const body = await readBody(req, REQUEST_LIMITS.maxBodyBytes);
    if (!body.ok) return fail(body.code, body.message);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch {
      return fail('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const valid = validateCharacterRequest(parsed);
    if (!valid.ok) return fail('BAD_REQUEST', valid.message);
    const logBase = { endpoint: 'character', promptChars: valid.request.director.prompt.length, memories: valid.request.memories.length };
    if (config.mode !== 'live') {
      return fail('NOT_LIVE', 'Living Characters need live Gemini; this server runs in recorded mode, so no character can answer.', {}, logBase);
    }
    if (!config.keyConfigured) return fail('NO_KEY', 'Live mode needs GEMINI_API_KEY in the server environment.', {}, logBase);
    const wait = lastUpstreamAt + config.minIntervalMs - now();
    if (wait > 0) return fail('LOCAL_RATE_LIMITED', 'Please wait before sending another live request.', { retryAfterSec: Math.ceil(wait / 1000) }, logBase);
    if (currentCharacter) {
      currentCharacter.superseded = true;
      currentCharacter.abort.abort();
    }
    const mine = { abort: new AbortController(), superseded: false };
    currentCharacter = mine;
    const onClose = () => {
      if (!res.writableEnded) mine.abort.abort();
    };
    res.on('close', onClose);
    try {
      const result = await callGeminiWithRetry(config, buildCharacterGeminiBody(valid.request), { fetchImpl, signal: mine.abort.signal, onAttempt: () => (lastUpstreamAt = now()), ...(sleep ? { sleep } : {}) });
      if (mine.superseded) return fail('SUPERSEDED', 'A newer character message replaced this one.', {}, logBase);
      if (!result.ok) {
        const extra = upstreamExtras(result);
        return fail(result.code, result.message, extra, { ...logBase, ...logExtras(extra) });
      }
      const checked = checkCharacterText(result.text);
      if (!checked.ok) return fail('INVALID_PROPOSAL', 'The character reply did not pass validation.', { issues: checked.issues }, { ...logBase, issues: checked.issues.length });
      const success = { ok: true, mode: config.mode, requestId, text: result.text, model: result.modelVersion ?? config.model, finishReason: result.finishReason };
      if (!res.writableEnded && !res.destroyed) sendJson(res, 200, success);
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: 200, ms: now() - started, ...logBase });
    } finally {
      if (currentCharacter === mine) currentCharacter = null;
      res.off('close', onClose);
    }
  }

  /**
   * POST /api/director/humanlens: one visual review call (live only). Recorded mode never
   * fabricates a review (NOT_LIVE), matching every other Director endpoint's honesty rule.
   */
  async function handleHumanLens(req: IncomingMessage, res: ServerResponse, requestId: string, started: number, fail: Fail): Promise<void> {
    const body = await readBody(req, HUMANLENS_REQUEST_LIMITS.maxBodyBytes);
    if (!body.ok) return fail(body.code, body.message);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.text);
    } catch {
      return fail('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const valid = validateHumanLensRequest(parsed);
    if (!valid.ok) return fail('BAD_REQUEST', valid.message);
    const logBase = { endpoint: 'humanlens', promptChars: valid.request.prompt.length, images: valid.request.images.length };
    if (config.mode !== 'live') return fail('NOT_LIVE', 'Live Gemini is not configured on this server, so no visual review is available.', {}, logBase);
    if (!config.keyConfigured) return fail('NO_KEY', 'Live mode needs GEMINI_API_KEY in the server environment.', {}, logBase);
    const wait = lastUpstreamAt + config.minIntervalMs - now();
    if (wait > 0) return fail('LOCAL_RATE_LIMITED', 'Please wait before sending another live request.', { retryAfterSec: Math.ceil(wait / 1000) }, logBase);
    if (currentHumanLens) {
      currentHumanLens.superseded = true;
      currentHumanLens.abort.abort();
    }
    const mine = { abort: new AbortController(), superseded: false };
    currentHumanLens = mine;
    const onClose = () => {
      if (!res.writableEnded) mine.abort.abort();
    };
    res.on('close', onClose);
    try {
      const result = await callGeminiWithRetry(config, buildHumanLensGeminiBody(valid.request), { fetchImpl, signal: mine.abort.signal, onAttempt: () => (lastUpstreamAt = now()), ...(sleep ? { sleep } : {}) });
      if (mine.superseded) return fail('SUPERSEDED', 'A newer HumanLens review replaced this one.', {}, logBase);
      if (!result.ok) {
        const extra = upstreamExtras(result);
        return fail(result.code, result.message, extra, { ...logBase, ...logExtras(extra) });
      }
      const checked = checkHumanLensText(result.text);
      if (!checked.ok) return fail('INVALID_INTERPRETATION', 'The HumanLens review did not pass validation.', { issues: checked.issues.map((message) => ({ path: '', code: 'invalid_type' as const, message })) }, { ...logBase, issues: checked.issues.length });
      const success = { ok: true, mode: config.mode, requestId, review: checked.review, model: result.modelVersion ?? config.model, finishReason: result.finishReason };
      if (!res.writableEnded && !res.destroyed) sendJson(res, 200, success);
      logger.info({ event: 'director.request', requestId, mode: config.mode, status: 200, ms: now() - started, findings: checked.review.findings.length, ...logBase });
    } finally {
      if (currentHumanLens === mine) currentHumanLens = null;
      res.off('close', onClose);
    }
  }

  type Outcome =
    | { ok: true; text: string; recordingId?: string; extra: Partial<ProxySuccess> }
    | { ok: false; code: ProxyErrorCode; message: string; retryAfterSec?: number; attempts?: number; upstreamStatus?: string; detail?: string };

  async function live(request: DirectorRequest, signal: AbortSignal): Promise<Outcome> {
    if (!config.keyConfigured) return { ok: false, code: 'NO_KEY', message: 'Live mode needs GEMINI_API_KEY in the server environment.' };
    // Every attempt (including retries and failures) counts for call spacing.
    const result = await callGeminiWithRetry(config, buildGeminiBody(request), { fetchImpl, signal, onAttempt: () => (lastUpstreamAt = now()), ...(sleep ? { sleep } : {}) });
    if (!result.ok) return { ok: false, code: result.code, message: result.message, ...upstreamExtras(result) };
    return { ok: true, text: result.text, extra: { model: result.modelVersion ?? config.model, finishReason: result.finishReason } };
  }

  async function recorded(request: DirectorRequest, signal: AbortSignal): Promise<Outcome> {
    await delay(config.recordedLatencyMs, signal);
    if (signal.aborted) return { ok: false, code: 'CANCELLED', message: 'The request was cancelled.' };
    const simulated = simulatedError(request.prompt);
    if (simulated) {
      switch (simulated) {
        case 'RATE_LIMITED':
          return { ok: false, code: 'RATE_LIMITED', message: 'Simulated rate limit (recorded mode).', retryAfterSec: 8 };
        case 'TIMEOUT':
          return { ok: false, code: 'TIMEOUT', message: 'Simulated timeout (recorded mode).' };
        case 'UPSTREAM':
          return { ok: false, code: 'UPSTREAM', message: 'Simulated upstream error (recorded mode).' };
        case 'BLOCKED_SAFETY':
          return { ok: false, code: 'BLOCKED_SAFETY', message: 'Simulated safety block (recorded mode).' };
        case 'AUTH':
          return { ok: false, code: 'AUTH', message: 'Simulated authentication error (recorded mode).' };
        default:
          return { ok: true, text: SIMULATED_BODIES[simulated], recordingId: `simulated-${simulated.toLowerCase()}`, extra: { recordingId: `simulated-${simulated.toLowerCase()}` } };
      }
    }
    const recording = selectRecording(request.mode, request.prompt);
    return {
      ok: true,
      text: JSON.stringify(recording.response),
      recordingId: recording.id,
      extra: { recordingId: recording.id, recordingLabel: recording.label },
    };
  }
}

/** Returns a reason string if the request must be refused, else null. */
function checkOrigin(req: IncomingMessage): string | null {
  const host = req.headers.host;
  if (!host) return 'Missing Host header.';
  let hostUrl: URL;
  try {
    hostUrl = new URL(`http://${host}`);
  } catch {
    return 'Invalid Host header.';
  }
  if (!LOCAL_HOSTNAMES.has(hostUrl.hostname)) return 'The Director only accepts requests to localhost.';

  const site = req.headers['sec-fetch-site'];
  if (typeof site === 'string' && site !== 'same-origin' && site !== 'none') return 'Cross-site requests are not allowed.';

  const origin = req.headers.origin;
  if (typeof origin === 'string') {
    let o: URL;
    try {
      o = new URL(origin);
    } catch {
      return 'Invalid Origin header.';
    }
    if (o.protocol !== 'http:' || o.host !== hostUrl.host) return 'Cross-origin requests are not allowed.';
  }
  return null;
}

type BodyResult = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly code: 'TOO_LARGE' | 'BAD_REQUEST'; readonly message: string };

function readBody(req: IncomingMessage, limit: number): Promise<BodyResult> {
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > limit) {
    req.resume(); // drain and discard
    return Promise.resolve({ ok: false, code: 'TOO_LARGE', message: `Request body exceeds ${limit} bytes.` });
  }
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const finish = (result: BodyResult) => {
      if (done) return;
      done = true;
      resolve(result);
    };
    req.on('data', (chunk: Buffer) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        chunks.length = 0;
        finish({ ok: false, code: 'TOO_LARGE', message: `Request body exceeds ${limit} bytes.` });
        return; // keep draining; the response is sent by the caller
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        finish({ ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)) });
      } catch {
        finish({ ok: false, code: 'BAD_REQUEST', message: 'Request body is not valid UTF-8.' });
      }
    });
    req.on('error', () => finish({ ok: false, code: 'BAD_REQUEST', message: 'Could not read the request body.' }));
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload).toString(),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...headers,
  });
  res.end(payload);
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}
