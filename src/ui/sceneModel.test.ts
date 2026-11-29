/**
 * runSceneFromImage (Master Engine Development Mission, P0, 2026-11-29): the browser-side view
 * model for image-guided generation. Mirrors runSceneAi's own testing style in
 * server/director/scene.test.ts -- only the interpreter (the network boundary) is mocked; the
 * real parseScenePlan/buildSceneWorld pipeline runs underneath, so this proves the whole chain
 * from a Gemini-shaped response to a buildable world, not just that the function is called.
 */
import { describe, expect, it } from 'vitest';
import { runSceneFromImage, type ImageSceneInterpreter } from './sceneModel';

const IMAGE = { mimeType: 'image/png' as const, data: 'aGVsbG8=' };

const MUSEUM_PLAN = {
  title: 'Hand-drawn castle hall',
  summary: 'A great hall, interpreted from a child\'s drawing of a castle.',
  kind: 'interior',
  timeOfDay: 'day',
  weather: 'clear',
  accessible: false,
  buildings: [],
  streetItems: [],
  gardens: [],
  rooms: [{ type: 'lobby', label: 'Great hall', width: 8, depth: 6, openToPrevious: false, items: [{ assetId: 'museum-bench', count: 2 }, { assetId: 'potted-plant', count: 2 }] }],
  unsupported: ['The drawing\'s crayon texture could not be reproduced exactly.'],
};

describe('runSceneFromImage', () => {
  it('builds a real world from a valid Gemini-shaped plan, labelled as AI and naming the image origin', async () => {
    const interpret: ImageSceneInterpreter = async () => ({ ok: true, requestId: 'r1', model: 'gemini-3.5-flash-lite-001', plan: MUSEUM_PLAN });
    const run = await runSceneFromImage(IMAGE, 'a castle with a great hall', interpret, new AbortController().signal, 0);
    expect(run.status.state).toBe('ai-success');
    expect(run.view.state).toBe('ready');
    if (run.view.state !== 'ready') return;
    expect(run.view.aiInference).toBe(true);
    expect(run.view.title).toBe('Hand-drawn castle hall');
    expect(run.view.warnings.join(' ')).toMatch(/crayon texture/);
    expect(run.buildable?.world.order.length).toBeGreaterThan(0);
  });

  it('no accompanying text still produces a valid request and result', async () => {
    const interpret: ImageSceneInterpreter = async (_image, prompt) => {
      expect(prompt).toBe('');
      return { ok: true, requestId: 'r1', model: 'gemini-3.5-flash-lite-001', plan: MUSEUM_PLAN };
    };
    const run = await runSceneFromImage(IMAGE, '', interpret, new AbortController().signal, 0);
    expect(run.status.state).toBe('ai-success');
  });

  it('NOT_LIVE/NO_KEY is reported honestly as unavailable, with no deterministic substitute (unlike text prompts, there is no keyword fallback for an image)', async () => {
    const interpret: ImageSceneInterpreter = async () => ({ ok: false, code: 'NOT_LIVE', message: 'Live Gemini is not configured on this server.', issues: [] });
    const run = await runSceneFromImage(IMAGE, '', interpret, new AbortController().signal, 0);
    expect(run.status.state).toBe('fallback');
    expect(run.view.state).toBe('error');
    expect(run.buildable).toBeNull();
    if (run.view.state === 'error') expect(run.view.message).toMatch(/needs live Gemini/);
  });

  it('a malformed plan (no rooms) fails validation cleanly, not silently', async () => {
    const empty = { ...MUSEUM_PLAN, rooms: [] };
    const interpret: ImageSceneInterpreter = async () => ({ ok: true, requestId: 'r1', model: 'gemini-3.5-flash-lite-001', plan: empty });
    const run = await runSceneFromImage(IMAGE, '', interpret, new AbortController().signal, 0);
    expect(run.status.state).toBe('validation-failure');
    expect(run.buildable).toBeNull();
  });

  it('cancellation returns idle with no buildable world', async () => {
    const controller = new AbortController();
    controller.abort();
    const interpret: ImageSceneInterpreter = async () => ({ ok: false, code: 'CANCELLED', message: 'cancelled', issues: [] });
    const run = await runSceneFromImage(IMAGE, '', interpret, controller.signal, 0);
    expect(run.view.state).toBe('idle');
    expect(run.buildable).toBeNull();
  });
});
