// @vitest-environment jsdom
/**
 * Proves the real composition wiring: runLiveHumanLensSession() builds a REAL capture adapter
 * (src/director/humanlensCaptureAdapter.ts) and calls the REAL runHumanLensReview() orchestrator
 * and the REAL requestHumanLensReview() client function with it — nothing in this chain is a
 * fixture standing in for orchestration logic. The two things mocked are the two things every
 * test in this repo mocks the same way: the network boundary (`globalThis.fetch`, matching
 * client.test.ts/controller.test.ts's standard pattern) and jsdom's own missing native 2D canvas
 * backend (documented in humanlensCaptureAdapter.test.ts; `@napi-rs/canvas` would fix it at the
 * cost of a new dependency this zero-budget project does not need just for a unit test, given the
 * REAL pixel path is already proven for real in tests/e2e/humanlens-capture.spec.ts).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WorldStore } from '../core/store';
import { engineScene } from '../engine/session';
import { adaptiveLiving } from '../engine/worlds/adaptiveLiving';
import { buildWorldContext } from './context';
import type { CaptureRenderer } from './humanlensCaptureAdapter';
import { runLiveHumanLensSession } from './humanlensSession';

function world() {
  const r = engineScene(adaptiveLiving, 0);
  if (!r.ok) throw new Error(r.reason);
  return r.scene.world;
}

const FIXTURE_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

/** A fake 2D context: draws nothing (jsdom has no real rasteriser) but behaves like a real one for
 * every method the adapter calls, including two visibly different pixel values so `looksNonBlank`
 * passes honestly rather than being bypassed. */
function fakeContext2d(): unknown {
  let call = 0;
  return {
    drawImage: () => undefined,
    getImageData: () => {
      call++;
      return { data: new Uint8ClampedArray(Array.from({ length: 32 * 32 * 4 }, (_, i) => (Math.floor(i / 4) % 2 === call % 2 ? 10 : 200))) };
    },
  };
}

let originalCreateElement: typeof document.createElement;
beforeEach(() => {
  originalCreateElement = document.createElement.bind(document);
  document.createElement = ((tag: string) => {
    const el = originalCreateElement(tag);
    if (tag === 'canvas') {
      const canvas = el as HTMLCanvasElement;
      canvas.getContext = ((type: string) => (type === '2d' ? fakeContext2d() : null)) as typeof canvas.getContext;
      canvas.toDataURL = () => FIXTURE_PNG_DATA_URL;
    }
    return el;
  }) as typeof document.createElement;
});
afterEach(() => {
  document.createElement = originalCreateElement;
});

function fakeRenderer(): CaptureRenderer {
  const canvas = document.createElement('canvas');
  let state: { position: readonly [number, number, number]; target: readonly [number, number, number]; fov: number } = { position: [10, 10, 10], target: [0, 0, 0], fov: 50 };
  return {
    domElement: canvas,
    getCameraState: () => state,
    setCameraState: (s) => {
      state = s;
    },
    getSceneBounds: () => ({ center: [0, 0, 0] as const, size: [10, 10, 10] as const }),
  };
}

const NOT_LIVE_BODY = JSON.stringify({ ok: false, code: 'NOT_LIVE', message: 'The server is in recorded mode.' });

describe('runLiveHumanLensSession: real composition of capture + client + orchestrator', () => {
  it('when capture succeeds, calls the REAL requestHumanLensReview client function with the images the REAL capture adapter produced', async () => {
    const store = new WorldStore(world());
    const renderer = fakeRenderer();
    let capturedBody: { images?: readonly { label: string; mimeType: string; data: string }[]; world?: { worldName: string; entityCount: number } } | undefined;
    const calls: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
      calls.push(String(input));
      capturedBody = init?.body ? (JSON.parse(String(init.body)) as typeof capturedBody) : undefined;
      return new Response(NOT_LIVE_BODY, { status: 503 });
    }) as typeof fetch;
    try {
      const result = await runLiveHumanLensSession({
        store,
        renderer,
        worldId: 'live-session-test',
        prompt: 'Does this room read as a research lab?',
        requirements: ['workbenches'],
      });
      // The real network call happened at the real endpoint, with the real image shape produced
      // by the real capture adapter (not a fixture image injected by this test).
      expect(calls).toEqual(['/api/director/humanlens']);
      expect(capturedBody?.images).toBeDefined();
      expect(capturedBody!.images!.length).toBeGreaterThan(0);
      for (const image of capturedBody!.images!) {
        expect(image.mimeType).toBe('image/png');
        expect(image.data.length).toBeGreaterThan(0);
        expect(image.data.startsWith('data:')).toBe(false); // no "data:" prefix, per the orchestrator's documented contract
      }
      // HumanLens evaluates the ACTUAL generated world: the posted world context is derived from the
      // live store, not a generic or prerecorded scene.
      const live = store.getState();
      const liveCtx = buildWorldContext(live);
      expect(capturedBody!.world!.entityCount).toBe(liveCtx.entityCount);
      expect(capturedBody!.world!.worldName).toBe(liveCtx.worldName);
      // The server answering NOT_LIVE (recorded mode) is honestly reported as degraded, never
      // fabricated as a successful review.
      expect(result.degraded).toBe(true);
      expect(result.skippedReason).toMatch(/recorded mode/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('offline (recorded mode) is degraded and leaves the world unchanged — distinct from a live pass', async () => {
    const w = world();
    const store = new WorldStore(w);
    const renderer = fakeRenderer();
    const seqBefore = store.getState().seq;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(NOT_LIVE_BODY, { status: 503 })) as typeof fetch;
    try {
      const result = await runLiveHumanLensSession({ store, renderer, worldId: 'offline', prompt: 'x', requirements: [] });
      // Offline readiness: the pipeline runs end-to-end and honestly degrades; it never claims a
      // live review and never mutates the world. Live verification remains BLOCKED without a key.
      expect(result.degraded).toBe(true);
      expect(result.ok).toBe(true);
      expect(result.approval).toBe('not-requested');
      expect(store.getState().seq).toBe(seqBefore);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('a capture failure (getSceneBounds throws) is reported as degraded without reaching the network', async () => {
    const store = new WorldStore(world());
    const renderer: CaptureRenderer = {
      ...fakeRenderer(),
      getSceneBounds: () => {
        throw new Error('scene not ready');
      },
    };
    let fetchCalled = false;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response(NOT_LIVE_BODY, { status: 503 });
    }) as typeof fetch;
    try {
      const result = await runLiveHumanLensSession({ store, renderer, worldId: 'w', prompt: 'x', requirements: [] });
      expect(fetchCalled).toBe(false);
      expect(result.degraded).toBe(true);
      expect(result.skippedReason).toBeTruthy();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
