/**
 * Seven-case acceptance matrix (rescue, priority 6) over ACTUAL constructed
 * worlds (deterministic, no quota). Each case asserts the built blueprint and
 * the semantic archetypes emitted for the renderer — not unit-test counts and
 * not prerecorded fixtures. Rendered screenshots are produced by the browser
 * e2e suite (tests/e2e/acceptance.spec.ts); this file is the semantic matrix.
 */
import { describe, expect, it } from 'vitest';
import { runSceneDeterministic } from '../ui/sceneModel';
import { blueprintToEvents } from './adapter';
import { generateWorldDeterministic, preferredCandidate } from './generate';
import { interpretPrompt } from './interpret';
import { checkSemantics } from './semanticGate';
import type { WorldBlueprint } from './types';

function build(prompt: string): { bp: WorldBlueprint; arch: string[] } {
  const r = generateWorldDeterministic({ prompt });
  if (!r.ok) throw new Error(`${prompt}: ${r.message}`);
  const c = preferredCandidate(r);
  const bp = c.blueprint;
  const arch = blueprintToEvents(bp, { archetypes: 'semantic' }).flatMap((e) =>
    e.type === 'entity/added' ? [e.entity.components.visual?.archetype ?? ''] : [],
  );
  return { bp, arch };
}

const towerCount = (bp: WorldBlueprint) => bp.structures.filter((s) => s.structureKind === 'tower').length;

describe('acceptance matrix (real worlds)', () => {
  it('1. furnished modern family home → a furnished home (SceneKit)', () => {
    const run = runSceneDeterministic('a furnished modern family home with a living room and kitchen', '', 0);
    expect(run.view.state).toBe('ready');
    expect(run.buildable).not.toBeNull();
  });

  it('2. medieval stone castle with five towers → castle + five towers', () => {
    const { bp, arch } = build('a medieval stone castle with five towers');
    expect(bp.structures.some((s) => s.structureKind === 'castle')).toBe(true);
    expect(towerCount(bp)).toBeGreaterThanOrEqual(5);
    expect(arch).toContain('wg.castle');
    expect(arch).toContain('wg.tower');
    expect(arch).not.toContain('wg.house');
  });

  it('3. pastel fairy-tale castle (image case, text proxy) → castle + towers', () => {
    const { bp } = build('a pastel fairy-tale castle with pink pointed roofs and two side towers');
    expect(bp.structures.some((s) => s.structureKind === 'castle')).toBe(true);
    expect(towerCount(bp)).toBeGreaterThanOrEqual(1);
  });

  it('4. tropical mountainous island → island terrain, relief and waterfall', () => {
    const { bp } = build('a tropical mountainous island surrounded by the sea with a waterfall');
    expect(bp.terrain.islandRadius).not.toBeNull();
    expect(bp.terrain.regions.length).toBeGreaterThanOrEqual(1);
    expect(bp.water.waterfalls.length).toBeGreaterThanOrEqual(1);
  });

  it('5. forest with a lake and a waterfall → vegetation, lake and waterfall', () => {
    const { bp } = build('a forest with a lake and a waterfall');
    expect(bp.vegetation.length).toBeGreaterThanOrEqual(1);
    expect(bp.water.lakes.length).toBeGreaterThanOrEqual(1);
    expect(bp.water.waterfalls.length).toBeGreaterThanOrEqual(1);
  });

  it('6. Egyptian-inspired temple (museum stand-in) → a temple hall', () => {
    const { bp } = build('an Egyptian temple with grand halls');
    expect(bp.structures.some((s) => s.structureKind === 'temple')).toBe(true);
  });

  it('7. unseen creative prompt → a valid, non-empty world that passes the gate', () => {
    const prompt = 'a floating monastery above the clouds at sunrise';
    const { bp } = build(prompt);
    expect(bp.structures.length).toBeGreaterThan(0);
    expect(checkSemantics(bp, interpretPrompt(prompt)).ok).toBe(true);
  });

  it('variation: two forest prompts produce different worlds', () => {
    const a = build('a misty pine forest with a river');
    const b = build('a sunny birch forest with a small pond');
    expect(a.bp.identity.seed).not.toBe(b.bp.identity.seed);
    expect(JSON.stringify(a.bp.structures)).not.toBe(JSON.stringify(b.bp.structures));
  });
});