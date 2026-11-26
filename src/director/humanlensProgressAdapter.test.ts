/**
 * Compile- and run-time proof that Kilo's vendored HumanLensProgress (src/ui/humanLensProgress.ts)
 * satisfies the orchestrator's ProgressSink contract (src/director/humanlensOrchestrator.ts)
 * directly, with no adapter object needed: the orchestrator can drive the real class instance.
 */
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { HumanLensProgress } from '../ui/humanLensProgress';
import type { ProgressSink } from './humanlensOrchestrator';

describe('HumanLensProgress satisfies ProgressSink', () => {
  it('a real HumanLensProgress instance can be passed anywhere a ProgressSink is expected', () => {
    const progress = new HumanLensProgress();
    // This assignment is itself the compile-time proof; if the shapes diverge, `npm run typecheck` fails.
    const sink: ProgressSink = progress;
    sink.start();
    expect(progress.getState().isActive).toBe(true);
    sink.setPhaseProgress(0.5);
    expect(progress.getState().phaseProgress).toBe(0.5);
    sink.addFinding({ id: 'f1', severity: 'warning', category: 'geometry', message: 'x' });
    expect(progress.getState().findings).toHaveLength(1);
    sink.applyRepair({ findingId: 'f1', action: 'x', status: 'completed' });
    expect(progress.getState().repairs).toHaveLength(1);
    sink.complete(true);
    expect(progress.getState().isDegraded).toBe(true);
    expect(progress.getState().currentPhase).toBe('ready');
  });
});
