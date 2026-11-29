/**
 * Browser client for AI scene planning, served by the local Director proxy at
 * /api/director/scene. Same-origin relative URL only: the browser never talks
 * to Gemini and never sees the API key. The response is untrusted; its
 * envelope is checked here and the plan is validated again by `parseScenePlan`.
 */
export const SCENE_ENDPOINT = '/api/director/scene';
/** Image-guided generation (Master Engine Development Mission, P0, 2026-11-29): same response shape and validation as SCENE_ENDPOINT, served at a separate path so the server can size-limit the (larger) image request body independently. */
export const IMAGE_SCENE_ENDPOINT = '/api/director/image-scene';
const MAX_RESPONSE_CHARS = 128 * 1024;
/** Client-side ceiling before any upload is attempted; the server enforces its own limit independently and is the authority. */
export const IMAGE_SCENE_MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type AiSceneResult =
  | { readonly ok: true; readonly requestId: string; readonly model: string; readonly plan: unknown }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly retryAfterSec?: number;
      readonly issues: readonly string[];
      readonly attempts?: number;
      readonly upstreamStatus?: string;
      readonly detail?: string;
    };

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export async function requestAiScene(prompt: string, options: { signal?: AbortSignal; fetchImpl?: FetchFn } = {}): Promise<AiSceneResult> {
  const fetchImpl: FetchFn = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  let response: Response;
  try {
    response = await fetchImpl(SCENE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt }),
      credentials: 'same-origin',
      cache: 'no-store',
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) return failure('CANCELLED', 'The request was cancelled.');
    return failure('NETWORK', 'Could not reach the WORLDWEAVER server.');
  }
  return parseSceneResponse(response);
}

function failure(code: string, message: string): AiSceneResult {
  return { ok: false, code, message, issues: [] };
}

export interface ImageSceneUpload {
  readonly mimeType: 'image/png' | 'image/jpeg';
  /** Base64, no data: prefix. The caller is responsible for compressing/encoding the image before this call. */
  readonly data: string;
}

/**
 * Image-guided generation: an uploaded reference image (photograph, sketch, architectural
 * concept or child's drawing), plus an optional short text instruction. Same server-side
 * validation, catalog and response schema as `requestAiScene` -- this is a different endpoint
 * only because the request body is larger (an image) and is size-limited independently on the
 * server. The response envelope and error handling are intentionally identical to
 * `requestAiScene`'s so callers can treat both the same way once the request is sent.
 */
export async function requestAiImageScene(image: ImageSceneUpload, prompt = '', options: { signal?: AbortSignal; fetchImpl?: FetchFn } = {}): Promise<AiSceneResult> {
  const fetchImpl: FetchFn = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  let response: Response;
  try {
    response = await fetchImpl(IMAGE_SCENE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt, image }),
      credentials: 'same-origin',
      cache: 'no-store',
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) return failure('CANCELLED', 'The request was cancelled.');
    return failure('NETWORK', 'Could not reach the WORLDWEAVER server.');
  }
  return parseSceneResponse(response);
}

async function parseSceneResponse(response: Response): Promise<AiSceneResult> {
  let raw: string;
  try {
    raw = await response.text();
  } catch {
    return failure('NETWORK', 'The connection to the WORLDWEAVER server was interrupted.');
  }
  if (raw.length > MAX_RESPONSE_CHARS) return failure('MALFORMED_RESPONSE', 'The server returned an unexpectedly large response.');
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return failure('MALFORMED_RESPONSE', `The server returned an unreadable response (HTTP ${response.status}).`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return failure('MALFORMED_RESPONSE', `Unexpected response (HTTP ${response.status}).`);
  const d = data as Record<string, unknown>;
  if (d.ok === true) {
    const requestId = str(d.requestId, 64);
    if (!requestId || d.mode !== 'live' || !('plan' in d)) return failure('MALFORMED_RESPONSE', 'The server response is missing required fields.');
    return { ok: true, requestId, model: str(d.model, 80) ?? 'unknown', plan: d.plan };
  }
  const code = typeof d.code === 'string' && /^[A-Z_]{2,40}$/.test(d.code) ? d.code : 'UPSTREAM';
  const retryAfterSec = typeof d.retryAfterSec === 'number' && Number.isFinite(d.retryAfterSec) && d.retryAfterSec >= 0 ? Math.min(3600, Math.ceil(d.retryAfterSec)) : undefined;
  const issues = Array.isArray(d.issues)
    ? d.issues.slice(0, 10).flatMap((i) => {
        const m = i && typeof i === 'object' ? str((i as Record<string, unknown>).message, 200) : undefined;
        return m ? [m] : [];
      })
    : [];
  const attempts = typeof d.attempts === 'number' && Number.isInteger(d.attempts) && d.attempts >= 1 && d.attempts <= 10 ? d.attempts : undefined;
  const upstreamStatus = typeof d.upstreamStatus === 'string' && /^[A-Z_]{2,40}$/.test(d.upstreamStatus) ? d.upstreamStatus : undefined;
  const detail = str(d.detail, 200);
  return {
    ok: false,
    code,
    message: str(d.message, 300) ?? `The server reported an error (HTTP ${response.status}).`,
    issues,
    ...(retryAfterSec !== undefined ? { retryAfterSec } : {}),
    ...(attempts !== undefined ? { attempts } : {}),
    ...(upstreamStatus ? { upstreamStatus } : {}),
    ...(detail ? { detail } : {}),
  };
}

function str(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
  if (clean.length === 0) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}
