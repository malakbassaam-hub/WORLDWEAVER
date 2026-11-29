// @vitest-environment jsdom
/**
 * Real end-to-end proof that a LIVE-Gemini scene build fires `onLiveSceneBuilt`, and that the
 * offline/deterministic fallback never does. This is the missing test flagged in the 2026-11-28
 * checkpoint: CommandBar.createScene()'s automatic HumanLens trigger point had no direct test.
 *
 * "Live" here means the request function behaves exactly like a live Gemini response (a real,
 * valid ScenePlan object, run through the REAL parseScenePlan + buildSceneWorld pipeline, no
 * fixture standing in for that logic) - only the network boundary (sceneInterpret) is a test
 * double, matching this codebase's standard pattern (see server/director/scene.test.ts's
 * mockGemini).
 */
import { describe, expect, it, vi } from 'vitest';
import { CommandBar, type CommandBarDeps } from './commandBar';
import { WorldStore } from '../core/store';
import { buildCrystalKingdom } from '../worlds/crystalKingdom';
import { DirectorController } from '../director/controller';
import type { ClientResult } from '../director/client';
import type { AiSceneResult } from '../scenekit/aiClient';

const VALID_PLAN = {
  schema: 'worldweaver.sceneplan',
  version: 1,
  title: 'Cosy studio',
  summary: 'A small studio apartment.',
  kind: 'interior',
  timeOfDay: 'day',
  weather: 'clear',
  accessible: false,
  buildings: [],
  streetItems: [],
  gardens: [],
  rooms: [{ type: 'living', label: 'Living area', width: 4.5, depth: 4, openToPrevious: false, items: [{ assetId: 'sofa', count: 1 }, { assetId: 'coffee-table', count: 1 }] }],
  unsupported: [],
};

function baseDeps(overrides: Partial<CommandBarDeps> = {}): CommandBarDeps {
  const store = new WorldStore(buildCrystalKingdom());
  const director = new DirectorController({ store, request: async () => ({ ok: false, code: 'NOT_LIVE', message: 'x', issues: [] }) as ClientResult });
  return {
    store,
    director,
    aiAvailable: true,
    model: 'gemini-3.5-flash-lite',
    studioSeaLevel: 0,
    sceneInterpret: async () => ({ ok: false, code: 'NOT_LIVE', message: 'not used by default', issues: [] }),
    landscapeInterpret: async () => ({ ok: false, code: 'NOT_LIVE', message: 'not used', issues: [] }),
    buildScene: () => undefined,
    buildLandscape: () => undefined,
    confirmReplace: (proceed) => proceed(),
    currentBlueprint: null,
    onApplied: () => undefined,
    undo: () => undefined,
    notify: () => undefined,
    ...overrides,
  };
}

/** Submits "create scene" through the real public textarea + form, exactly as a user would. */
async function submitCreateScene(bar: CommandBar, text: string): Promise<void> {
  const textarea = bar.element.querySelector('textarea') as HTMLTextAreaElement;
  textarea.value = text;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  const form = bar.element.querySelector('form') as HTMLFormElement;
  // jsdom's native form-submit-on-button-click wiring is unreliable; dispatching the form's own
  // 'submit' event directly exercises the SAME listener (e.preventDefault(); void this.submit())
  // the real click would, without depending on that wiring.
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  // submit() is async; flush microtasks and the Gemini mock's own promise resolution.
  for (let i = 0; i < 8; i++) await Promise.resolve();
}

describe('CommandBar: onLiveSceneBuilt fires only for a real live-Gemini success', () => {
  it('fires onLiveSceneBuilt with the original prompt after a live-Gemini scene is actually built', async () => {
    const onLiveSceneBuilt = vi.fn();
    let built = false;
    const deps = baseDeps({
      sceneInterpret: async (): Promise<AiSceneResult> => ({ ok: true, requestId: 'r1', model: 'gemini-3.5-flash-lite', plan: VALID_PLAN }),
      buildScene: () => {
        built = true;
      },
      onLiveSceneBuilt,
    });
    const bar = new CommandBar(deps);
    await submitCreateScene(bar, 'A cosy small studio apartment');
    expect(built).toBe(true); // the scene really was built before the hook fired
    expect(onLiveSceneBuilt).toHaveBeenCalledTimes(1);
    expect(onLiveSceneBuilt).toHaveBeenCalledWith('A cosy small studio apartment');
    bar.dispose();
  });

  it('does NOT fire onLiveSceneBuilt when Gemini is unavailable and the offline plan is built instead', async () => {
    const onLiveSceneBuilt = vi.fn();
    const deps = baseDeps({
      aiAvailable: false, // forces the deterministic path, exactly like "Gemini not configured"
      buildScene: () => undefined,
      onLiveSceneBuilt,
    });
    const bar = new CommandBar(deps);
    await submitCreateScene(bar, 'A cosy small studio apartment');
    expect(onLiveSceneBuilt).not.toHaveBeenCalled();
    bar.dispose();
  });

  it('does NOT fire onLiveSceneBuilt when Gemini returns a plan that fails validation (the offline fallback is offered instead, not auto-built)', async () => {
    const onLiveSceneBuilt = vi.fn();
    const deps = baseDeps({
      sceneInterpret: async (): Promise<AiSceneResult> => ({ ok: true, requestId: 'r1', model: 'gemini-3.5-flash-lite', plan: { kind: 'interior' /* no rooms, no title: fails parseScenePlan */ } }),
      onLiveSceneBuilt,
    });
    const bar = new CommandBar(deps);
    await submitCreateScene(bar, 'A cosy small studio apartment');
    expect(onLiveSceneBuilt).not.toHaveBeenCalled();
    bar.dispose();
  });

  it('is safe to omit entirely (optional dependency): a CommandBar without onLiveSceneBuilt still builds a live scene normally', async () => {
    let built = false;
    const deps = baseDeps({
      sceneInterpret: async (): Promise<AiSceneResult> => ({ ok: true, requestId: 'r1', model: 'gemini-3.5-flash-lite', plan: VALID_PLAN }),
      buildScene: () => {
        built = true;
      },
    });
    delete (deps as { onLiveSceneBuilt?: unknown }).onLiveSceneBuilt;
    const bar = new CommandBar(deps);
    await expect(submitCreateScene(bar, 'A cosy small studio apartment')).resolves.not.toThrow();
    expect(built).toBe(true);
    bar.dispose();
  });
});

describe('CommandBar: image-guided generation upload validation and lifecycle', () => {
  it('rejects unsupported image types before reading or calling the server', async () => {
    const interpret = vi.fn();
    const bar = new CommandBar(baseDeps({ imageSceneInterpret: interpret }));
    const input = bar.element.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File(['gif'], 'anim.gif', { type: 'image/gif' });
    Object.defineProperty(input, 'files', { value: [badFile], configurable: true });
    input.dispatchEvent(new Event('change'));
    await Promise.resolve();
    expect(interpret).not.toHaveBeenCalled();
    expect(bar.element.querySelector('[data-testid="cmd-status"]')?.textContent).toMatch(/PNG or JPEG/i);
    bar.dispose();
  });

  it('rejects empty and oversized (>6 MB) image files before encoding', async () => {
    const interpret = vi.fn();
    const bar = new CommandBar(baseDeps({ imageSceneInterpret: interpret }));
    const input = bar.element.querySelector('input[type="file"]') as HTMLInputElement;

    const empty = new File([], 'empty.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [empty], configurable: true });
    input.dispatchEvent(new Event('change'));
    await Promise.resolve();
    expect(bar.element.querySelector('[data-testid="cmd-status"]')?.textContent).toMatch(/empty/i);

    const big = new File([new Uint8Array(6 * 1024 * 1024 + 1)], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(input, 'files', { value: [big], configurable: true });
    input.dispatchEvent(new Event('change'));
    await Promise.resolve();
    expect(bar.element.querySelector('[data-testid="cmd-status"]')?.textContent).toMatch(/larger than 6 MB/i);
    expect(interpret).not.toHaveBeenCalled();
    bar.dispose();
  });
});
