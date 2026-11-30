# Provider-Independent AI Adapters (rescue, priority 5)

Date: 2026-11-30. Branch `integration/quality-gate-1125`.

## Current state (honest)
- The only wired provider is the **Gemini proxy** (`server/director/gemini.ts`,
  `callGeminiWithRetry`). It is already provider-shaped: a request body plus a
  text/JSON reply, with retry and rate limiting.
- No live calls were made during the rescue (no quota spent). Recorded mode is
  labelled "not AI" everywhere.

## Adapter abstraction (server-side)
A provider adapter is defined by three pure functions, so adding a provider does
not touch the planners or the client:
```ts
interface ProviderAdapter {
  id: string;                 // 'gemini' | 'openrouter' | ...
  label: string;
  requiresKey: boolean;
  buildBody(req): unknown;    // provider-specific request body
  parse(text): { ok, data } | { ok:false, issues }; // strict validation
}
```
`callGeminiWithRetry` already isolates transport (fetch, retry, rate limit); a
second adapter reuses the same retry/limiter and only swaps `buildBody`/`parse`
and the endpoint/key. The endpoint handlers (`worldgen`, `scene`, `image-world`,
`humanlens`) call `adapter.buildBody` and `adapter.parse`, so failover is a
per-request choice of adapter, not a rewrite.

## Failover policy (practical, quota-conscious)
1. Try the primary adapter (Gemini).
2. On `NO_KEY`/`NOT_LIVE` → report offline (recorded), never substitute.
3. On transient upstream error (after bounded retries) → try the next configured
   adapter **only if its key is present**; otherwise fail honestly.
4. Never make paid calls in tests; use recorded/offline fixtures.

## Owner action to enable a second provider (e.g., OpenRouter)
- Set the provider key in the **server** environment (e.g., `OPENROUTER_API_KEY`)
  and add an adapter entry with its endpoint + `buildBody`/`parse`.
- No client change and no key in the browser or saves.
- Until then, failover is single-provider (Gemini) and offline is the fallback.

## Not done (exact)
- A second live adapter is not implemented because no authorized second key is
  available and paid calls are disallowed. The abstraction above is the exact,
  minimal path; adding OpenRouter is a small server-only change once a key exists.