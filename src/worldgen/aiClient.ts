/**
 * Browser client for WorldGen's AI interpretation, served by the local
 * Director proxy at /api/director/worldgen. Same-origin relative URL only:
 * the browser never talks to Gemini and never sees the API key.
 *
 * The response is untrusted. Its envelope is checked here; the interpretation
 * itself is validated again with `parseInterpretation` before any planner
 * sees it (see worldgenModel.ts).
 */
export const WORLDGEN_ENDPOINT = '/api/director/worldgen';
export const IMAGE_WORLD_ENDPOINT = '/api/director/image-world';
const MAX_RESPONSE_CHARS = 64 * 1024;

export type AiInterpretationResult =
  | { readonly ok: true; readonly requestId: string; readonly model: string; readonly interpretation: unknown }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly retryAfterSec?: number;
      readonly issues: readonly string[];
      /** Upstream attempts the server made (retries happen only for transient failures). */
      readonly attempts?: number;
      /** Google's error status, e.g. "UNAVAILABLE" (sanitized by the server). */
      readonly upstreamStatus?: string;
      /** Google's error message (sanitized by the server). */
      readonly detail?: string;
    };

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
const defaultFetch: FetchFn = (input, init) => globalThis.fetch(input, init);

export async function requestAiInterpretation(prompt: string, options: { signal?: AbortSignal; fetchImpl?: FetchFn } = {}): Promise<AiInterpretationResult> {
  return postInterpretation(WORLDGEN_ENDPOINT, { prompt }, options);
}

/** Image-guided: the server interprets the image into a WorldGen Interpretation. */
export async function requestAiImageWorld(
  image: { mimeType: 'image/png' | 'image/jpeg'; data: string },
  prompt: string,
  options: { signal?: AbortSignal; fetchImpl?: FetchFn } = {},
): Promise<AiInterpretationResult> {
  return postInterpretation(IMAGE_WORLD_ENDPOINT, { prompt, image }, options);
}

async function postInterpretation(endpoint: string, payload: unknown, options: { signal?: AbortSignal; fetchImpl?: FetchFn } = {}): Promise<AiInterpretationResult> {
  const fetchImpl = options.fetchImpl ?? defaultFetch;
  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin',
      cache: 'no-store',
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) return failure('CANCELLED', 'The request was cancelled.');
    return failure('NETWORK', 'Could not reach the WORLDWEAVER server.');
  }
  let raw: string;
  try {
    raw = await response.text();
  } catch {
    if (options.signal?.aborted) return failure('CANCELLED', 'The request was cancelled.');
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
    if (!requestId || d.mode !== 'live' || !('interpretation' in d)) return failure('MALFORMED_RESPONSE', 'The server response is missing required fields.');
    return { ok: true, requestId, model: str(d.model, 80) ?? 'unknown', interpretation: d.interpretation };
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

function failure(code: string, message: string): AiInterpretationResult {
  return { ok: false, code, message, issues: [] };
}

function str(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
  if (clean.length === 0) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}
