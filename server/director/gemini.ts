/**
 * Upstream calls to Gemini generateContent. `callGemini` makes exactly one
 * call. `callGeminiWithRetry` adds a bounded retry (default 3 attempts,
 * exponential backoff, never faster than the live-call spacing) for
 * transient failures only: HTTP 500/502/503/504 and network errors.
 */
import type { DirectorConfig } from './config';

export type UpstreamErrorCode =
  | 'NO_KEY'
  | 'AUTH'
  | 'MODEL_NOT_FOUND'
  | 'UPSTREAM_BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'UPSTREAM'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'BLOCKED_SAFETY'
  | 'TRUNCATED'
  | 'EMPTY';

export type UpstreamResult =
  | { readonly ok: true; readonly text: string; readonly finishReason: string; readonly modelVersion?: string }
  | {
      readonly ok: false;
      readonly code: UpstreamErrorCode;
      readonly message: string;
      readonly status?: number;
      readonly retryAfterSec?: number;
      /** Google's error status, e.g. "UNAVAILABLE" or "RESOURCE_EXHAUSTED" (sanitized). */
      readonly upstreamStatus?: string;
      /** Google's error message, sanitized: key values redacted, control characters removed, at most 200 chars. */
      readonly detail?: string;
    };

export type FetchLike = (input: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

const MAX_UPSTREAM_BYTES = 1024 * 1024;
const SAFETY_REASONS = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'IMAGE_SAFETY']);

export async function callGemini(
  config: DirectorConfig,
  body: unknown,
  options: { fetchImpl: FetchLike; signal: AbortSignal },
): Promise<UpstreamResult> {
  const key = config.getApiKey();
  if (!key) return { ok: false, code: 'NO_KEY', message: 'Live mode needs GEMINI_API_KEY in the server environment.' };

  // The key travels ONLY in this header. The URL never contains it.
  const url = `${config.apiBase}/models/${encodeURIComponent(config.model)}:generateContent`;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), config.timeoutMs);
  const onCancel = () => timeout.abort();
  options.signal.addEventListener('abort', onCancel, { once: true });

  try {
    const res = await options.fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: timeout.signal,
    });
    const raw = await res.text();
    if (raw.length > MAX_UPSTREAM_BYTES) return { ok: false, code: 'UPSTREAM', message: 'Gemini returned an unexpectedly large response.', status: res.status };

    if (!res.ok) return mapHttpError(res.status, raw, res.headers.get('retry-after'), key);

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, code: 'UPSTREAM', message: 'Gemini returned a response that is not JSON.', status: res.status };
    }
    return readCandidate(data);
  } catch (error) {
    if (options.signal.aborted) return { ok: false, code: 'CANCELLED', message: 'The request was cancelled.' };
    if (timeout.signal.aborted) return { ok: false, code: 'TIMEOUT', message: `Gemini did not answer within ${Math.round(config.timeoutMs / 1000)} s.` };
    return { ok: false, code: 'NETWORK', message: `Could not reach Gemini (${safeName(error)}).` };
  } finally {
    clearTimeout(timer);
    options.signal.removeEventListener('abort', onCancel);
  }
}

function readCandidate(data: unknown): UpstreamResult {
  const d = (data ?? {}) as {
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: unknown }> } }>;
    modelVersion?: string;
  };
  if (d.promptFeedback?.blockReason) {
    return { ok: false, code: 'BLOCKED_SAFETY', message: 'Gemini blocked this request with its safety filters.' };
  }
  const candidate = Array.isArray(d.candidates) ? d.candidates[0] : undefined;
  if (!candidate) return { ok: false, code: 'EMPTY', message: 'Gemini returned no proposal.' };
  const finishReason = typeof candidate.finishReason === 'string' ? candidate.finishReason : 'UNKNOWN';
  if (SAFETY_REASONS.has(finishReason)) return { ok: false, code: 'BLOCKED_SAFETY', message: 'Gemini stopped this response with its safety filters.' };
  if (finishReason === 'MAX_TOKENS') return { ok: false, code: 'TRUNCATED', message: 'The proposal was cut off because it was too long. Try a smaller request.' };
  const text = (candidate.content?.parts ?? []).map((p) => (typeof p.text === 'string' ? p.text : '')).join('');
  if (text.trim().length === 0) return { ok: false, code: 'EMPTY', message: 'Gemini returned an empty proposal.' };
  return { ok: true, text, finishReason, ...(typeof d.modelVersion === 'string' ? { modelVersion: d.modelVersion } : {}) };
}

/**
 * Reads Google's error envelope ({ error: { status, message } }) and returns
 * a sanitized copy: the configured key and anything key-shaped are redacted,
 * control/bidi characters removed, length capped. Upstream bodies are never
 * forwarded as-is.
 */
export function upstreamErrorInfo(raw: string, key: string | null): { upstreamStatus?: string; detail?: string } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  const err = data && typeof data === 'object' ? (data as { error?: unknown }).error : undefined;
  if (!err || typeof err !== 'object') return {};
  const e = err as { status?: unknown; message?: unknown };
  const status = typeof e.status === 'string' && /^[A-Z_]{2,40}$/.test(e.status) ? e.status : undefined;
  let detail: string | undefined;
  if (typeof e.message === 'string') {
    let m = e.message;
    if (key) m = m.split(key).join('[redacted]');
    m = m.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
    if (m.length > 0) detail = m.length > 200 ? `${m.slice(0, 199)}…` : m;
  }
  return { ...(status ? { upstreamStatus: status } : {}), ...(detail ? { detail } : {}) };
}

function mapHttpError(status: number, raw: string, retryAfterHeader: string | null, key: string | null): UpstreamResult {
  const retryAfterSec = retryAfter(raw, retryAfterHeader);
  const info = upstreamErrorInfo(raw, key);
  const label = info.upstreamStatus ? ` ${info.upstreamStatus}` : '';
  if (status === 429) {
    return { ok: false, code: 'RATE_LIMITED', status, message: 'Gemini rate limit or quota reached.', ...(retryAfterSec !== undefined ? { retryAfterSec } : {}), ...info };
  }
  if (status === 401 || status === 403) return { ok: false, code: 'AUTH', status, message: 'Gemini rejected the configured API key or its permissions.', ...info };
  if (status === 404) return { ok: false, code: 'MODEL_NOT_FOUND', status, message: 'The configured Gemini model was not found.', ...info };
  if (status === 400) return { ok: false, code: 'UPSTREAM_BAD_REQUEST', status, message: 'Gemini rejected the request format.', ...info };
  return { ok: false, code: 'UPSTREAM', status, message: `Gemini returned an error (HTTP ${status}${label}).`, ...info };
}

// ---------------------------------------------------------------------------
// Bounded retry for transient failures
// ---------------------------------------------------------------------------

/** Transient = worth retrying: Gemini 5xx (500/502/503/504) or a network failure. */
export function isTransient(result: UpstreamResult): boolean {
  if (result.ok) return false;
  if (result.code === 'NETWORK') return true;
  return result.code === 'UPSTREAM' && result.status !== undefined && [500, 502, 503, 504].includes(result.status);
}

export interface RetryOptions {
  /** Creative scene requests may recover temporary 429/timeout failures. Legacy
   * callers keep their existing retry policy. Daily/exhausted quotas are not retried. */
  readonly retryTemporaryBusy?: boolean;
  readonly fetchImpl: FetchLike;
  readonly signal: AbortSignal;
  /** Called before every upstream attempt (attempt is 1-based), e.g. to record call spacing. */
  readonly onAttempt?: (attempt: number) => void;
  /** Injected for tests. Must resolve early (without throwing) when `signal` aborts. */
  readonly sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

export type RetriedResult = UpstreamResult & { readonly attempts: number };

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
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

/** Delay before retry n (1-based): exponential, never shorter than the live-call spacing. */
export function retryDelayMs(config: Pick<DirectorConfig, 'retryBaseDelayMs' | 'minIntervalMs'>, retry: number): number {
  return Math.max(config.minIntervalMs, config.retryBaseDelayMs * 2 ** (retry - 1));
}

/**
 * Calls Gemini up to `config.maxAttempts` times. Only transient failures are
 * retried; permanent ones (auth, bad request, model not found, quota 429,
 * safety, truncation, timeout) return at once. Cancellation stops waiting
 * and returns CANCELLED. The result reports how many attempts were made.
 */
export async function callGeminiWithRetry(config: DirectorConfig, body: unknown, options: RetryOptions): Promise<RetriedResult> {
  const sleep = options.sleep ?? abortableSleep;
  const started=Date.now();
  let attempt = 0;
  for (;;) {
    attempt += 1;
    options.onAttempt?.(attempt);
    const result = await callGemini(config, body, { fetchImpl: options.fetchImpl, signal: options.signal });
    const temporary=options.retryTemporaryBusy&&!result.ok&&(result.code==='TIMEOUT'||result.code==='RATE_LIMITED'&&result.retryAfterSec!==undefined&&result.retryAfterSec<=30&&!/daily|per day|limit[:\s]+0\b/i.test(result.detail??''));
    if (result.ok || !(isTransient(result)||temporary) || attempt >= config.maxAttempts) return { ...result, attempts: attempt };
    const delay=Math.max(retryDelayMs(config,attempt),!result.ok&&result.retryAfterSec?result.retryAfterSec*1000:0);
    if(Date.now()-started+delay+config.timeoutMs>110000)return{...result,attempts:attempt};
    await sleep(delay, options.signal);
    if (options.signal.aborted) return { ok: false, code: 'CANCELLED', message: 'The request was cancelled.', attempts: attempt };
  }
}

/** Reads Retry-After seconds, or google.rpc.RetryInfo "retryDelay": "13s". */
function retryAfter(raw: string, header: string | null): number | undefined {
  const fromHeader = header !== null ? Number(header) : NaN;
  if (Number.isFinite(fromHeader) && fromHeader >= 0) return Math.min(3600, Math.ceil(fromHeader));
  const match = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(raw);
  if (match?.[1]) return Math.min(3600, Math.ceil(Number(match[1])));
  return undefined;
}

function safeName(error: unknown): string {
  const name = error instanceof Error ? error.name : 'error';
  return /^[A-Za-z]{1,40}$/.test(name) ? name : 'error';
}
