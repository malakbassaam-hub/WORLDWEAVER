/**
 * Provider failover orchestration (rescue, priority 7). Provider-independent:
 * it does not know about Gemini or OpenRouter specifically — it takes an ordered
 * list of attempts and a retryability rule. The handlers supply the concrete
 * adapters (Gemini primary, OpenRouter optional secondary). No paid calls are
 * made here; tests inject mocks.
 */
export type AttemptResult =
  | { readonly ok: true; readonly text: string; readonly model: string }
  | { readonly ok: false; readonly code: string; readonly message: string };

/** Error codes worth trying the next provider for (transient / provider-shape). */
export const TRANSIENT_CODES: ReadonlySet<string> = new Set([
  'TIMEOUT', 'LOCAL_RATE_LIMITED', 'UPSTREAM', 'UNAVAILABLE', 'NETWORK', 'MALFORMED', 'RATE_LIMITED',
]);

export type Attempt = () => Promise<AttemptResult>;

/**
 * Runs attempts in order. A non-transient failure (e.g. NO_KEY, NOT_LIVE,
 * INVALID_INTERPRETATION) stops immediately — the next provider would not help
 * and the user must act. A transient failure falls through to the next attempt.
 */
export async function runWithFailover(attempts: readonly Attempt[]): Promise<AttemptResult> {
  let last: AttemptResult = { ok: false, code: 'NO_PROVIDER', message: 'No provider was configured.' };
  for (const attempt of attempts) {
    const r = await attempt();
    if (r.ok) return r;
    last = r;
    if (!TRANSIENT_CODES.has(r.code)) return r;
  }
  return last;
}