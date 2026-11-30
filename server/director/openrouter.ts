/**
 * OpenRouter provider adapter (rescue, priority 5/8). A second, provider-
 * independent adapter alongside the Gemini proxy. It is OPTIONAL: it is only
 * used when `OPENROUTER_API_KEY` is present in the SERVER environment. No key
 * is required to import this module or to run its mocked contract tests, and no
 * paid call is ever made by tests.
 *
 * OpenRouter speaks the OpenAI-style chat-completions format; the reply is JSON
 * (response_format json_object). The transport (fetch, timeout, abort) is
 * injected so tests never touch the network.
 */
export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const DEFAULT_OPENROUTER_MODEL = 'google/gemini-2.0-flash-001';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface OpenRouterDeps {
  readonly fetchImpl?: FetchLike;
  /** Overrides the env key (tests). */
  readonly key?: string | null;
  readonly model?: string;
}

export function openRouterKey(deps: OpenRouterDeps = {}): string | null {
  if (deps.key !== undefined) return deps.key;
  return process.env.OPENROUTER_API_KEY?.trim() || null;
}

export function openRouterConfigured(deps: OpenRouterDeps = {}): boolean {
  return openRouterKey(deps) !== null;
}

export interface OpenRouterImagePart {
  readonly type: 'image_url';
  readonly image_url: { readonly url: string };
}
export interface OpenRouterTextPart {
  readonly type: 'text';
  readonly text: string;
}
export type OpenRouterContentPart = OpenRouterTextPart | OpenRouterImagePart;

export interface OpenRouterBody {
  readonly model: string;
  readonly messages: readonly {
    readonly role: 'system' | 'user';
    readonly content: string | readonly OpenRouterContentPart[];
  }[];
  readonly response_format?: { readonly type: 'json_object' };
  readonly temperature?: number;
  readonly max_tokens?: number;
}

/** Builds an OpenAI-style chat body; images are inlined as data URLs. */
export function buildOpenRouterBody(
  system: string,
  userParts: readonly OpenRouterContentPart[],
  options: { model?: string; json?: boolean; temperature?: number; maxTokens?: number } = {},
): OpenRouterBody {
  return {
    model: options.model ?? DEFAULT_OPENROUTER_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userParts },
    ],
    ...(options.json ? { response_format: { type: 'json_object' } } : {}),
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
  };
}

export type OpenRouterResult =
  | { readonly ok: true; readonly text: string; readonly model: string }
  | { readonly ok: false; readonly code: string; readonly message: string };

/** One call. Returns the assistant text (JSON string when json mode). */
export async function callOpenRouter(body: OpenRouterBody, deps: OpenRouterDeps = {}): Promise<OpenRouterResult> {
  const key = openRouterKey(deps);
  if (!key) return { ok: false, code: 'NO_KEY', message: 'OPENROUTER_API_KEY is not set on the server.' };
  const fetchImpl = deps.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  let res: Response;
  try {
    res = await fetchImpl(OPENROUTER_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, code: 'NETWORK', message: 'Could not reach OpenRouter.' };
  }
  const raw = await res.text();
  if (!res.ok) return { ok: false, code: 'UPSTREAM', message: `OpenRouter HTTP ${res.status}.` };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, code: 'MALFORMED', message: 'OpenRouter returned an unreadable response.' };
  }
  const text = extractText(data);
  if (text === null) return { ok: false, code: 'MALFORMED', message: 'OpenRouter response had no assistant text.' };
  const model = extractModel(data) ?? body.model;
  return { ok: true, text, model };
}

function extractText(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const choices = (data as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const msg = (choices[0] as Record<string, unknown>)?.message as Record<string, unknown> | undefined;
  const content = msg?.content;
  return typeof content === 'string' ? content : null;
}

function extractModel(data: unknown): string | null {
  if (data && typeof data === 'object') {
    const m = (data as Record<string, unknown>).model;
    if (typeof m === 'string' && m.length > 0) return m;
  }
  return null;
}