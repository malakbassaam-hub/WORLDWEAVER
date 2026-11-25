/** Interior ScenePlan -> SceneLayout through the shared engine (the one production path for user-generated rooms). */
import type { SceneLayout } from '../scenekit/layoutCommon';
import type { ScenePlan } from '../scenekit/plan';
import { specFromPlan } from './fromPlan';
import { buildWorld, type EngineResult } from './orchestrator';

export interface PlanLayout {
  readonly layout: SceneLayout;
  readonly result: EngineResult;
  readonly notes: readonly string[];
}

export function planLayout(plan: ScenePlan, seed: number): PlanLayout {
  const { spec, notes } = specFromPlan(plan, seed);
  const result = buildWorld(spec);
  return { layout: { ...result.layout, warnings: [...notes, ...result.layout.warnings] }, result, notes };
}
