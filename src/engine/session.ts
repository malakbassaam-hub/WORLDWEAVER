/**
 * WorldSpec -> a world the studio can open: engine layout -> scene entities through the reducer.
 * The same function serves developer-authored HUMANOVA worlds and plans produced from a user's sentence.
 */
import { buildSceneWorld } from '../scenekit/build';
import { SCENE_PLAN_SCHEMA, type ScenePlan } from '../scenekit/plan';
import type { BuildableScene } from '../ui/sceneModel';
import { deterministicGenerator } from '../worldgen/provider';
import type { GeneratorInfo } from '../worldgen/types';
import { buildWorld, type EngineOptions, type EngineResult } from './orchestrator';
import type { WorldSpec } from './spec';

export type EngineSceneResult = { readonly ok: true; readonly scene: BuildableScene; readonly result: EngineResult } | { readonly ok: false; readonly reason: string; readonly result?: EngineResult };

export function planStub(spec: WorldSpec): ScenePlan {
  return {
    schema: SCENE_PLAN_SCHEMA,
    version: 1,
    title: spec.title,
    summary: spec.summary,
    kind: 'interior',
    timeOfDay: spec.environment.timeOfDay,
    weather: 'clear',
    buildings: [],
    streetItems: [],
    gardens: [],
    rooms: [],
    accessible: true,
    unsupported: [],
  };
}

export function engineScene(spec: WorldSpec, studioSeaLevel: number, generator: GeneratorInfo = { ...deterministicGenerator('Developer-authored exhibit built by the shared WORLDWEAVER engine from a written specification. No AI model was used.'), providerId: 'developer-authored' }, options: EngineOptions = {}): EngineSceneResult {
  const result = buildWorld(spec, options);
  if (!result.quality.ok) return { ok: false, reason: result.quality.issues.filter((i) => i.level === 'error').map((i) => i.message).join(' '), result };
  const built = buildSceneWorld(planStub(spec), { prompt: spec.summary, seed: spec.seed, generator, studioSeaLevel, layout: result.layout });
  if (!built.ok) return { ok: false, reason: built.reason, result };
  return { ok: true, scene: { world: built.world, blueprint: built.built.blueprint, built: built.built }, result };
}
