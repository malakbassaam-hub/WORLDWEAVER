// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  HumanLensProgress,
  HumanLensProgressUI,
  createHumanLensSystem,
  HUMAN_LENS_PHASES,
  type HumanLensFinding,
} from './humanLensProgress';

describe('HumanLensProgress', () => {
  let progress: HumanLensProgress;

  beforeEach(() => {
    progress = new HumanLensProgress();
  });

  it('HUMAN_LENS_PHASES has 9 phases', () => {
    expect(HUMAN_LENS_PHASES).toHaveLength(9);
  });

  it('phases are in correct order', () => {
    const ids = HUMAN_LENS_PHASES.map((p) => p.id);
    expect(ids).toEqual([
      'understanding',
      'planning',
      'building',
      'technical-validation',
      'humanlens-review',
      'refining',
      'final-review',
      'ready',
      'error',
    ]);
  });

  it('initial state is inactive', () => {
    const state = progress.getState();
    expect(state.isActive).toBe(false);
    expect(state.currentPhase).toBe('understanding');
    expect(state.overallProgress).toBe(0);
  });

  it('start activates and sets first phase', () => {
    progress.start();
    const state = progress.getState();
    expect(state.isActive).toBe(true);
    expect(state.currentPhase).toBe('understanding');
    expect(state.phaseProgress).toBe(0);
  });

  it('completePhase advances to next phase', () => {
    progress.start();
    progress.completePhase();
    const state = progress.getState();
    expect(state.currentPhase).toBe('planning');
    expect(state.overallProgress).toBeGreaterThan(0);
  });

  it('complete finishes at ready phase', () => {
    progress.start();
    // Advance through all phases to reach 'ready' (index 7, so 7 advances from index 0)
    for (let i = 0; i < 7; i++) {
      progress.completePhase();
    }
    const state = progress.getState();
    expect(state.currentPhase).toBe('ready');
    expect(state.overallProgress).toBe(1);
    expect(state.isActive).toBe(false);
  });

  it('cancel sets cancelled flag', () => {
    progress.start();
    progress.cancel();
    const state = progress.getState();
    expect(state.isCancelled).toBe(true);
    expect(state.isActive).toBe(false);
  });

  it('error transitions to error phase', () => {
    progress.start();
    progress.error(new Error('Test error'));
    const state = progress.getState();
    expect(state.currentPhase).toBe('error');
    expect(state.isActive).toBe(false);
  });

  it('setPhaseProgress clamps to 0-1', () => {
    progress.start();
    progress.setPhaseProgress(-0.5);
    expect(progress.getState().phaseProgress).toBe(0);
    progress.setPhaseProgress(1.5);
    expect(progress.getState().phaseProgress).toBe(1);
  });

  it('addFinding marks degraded and adds finding', () => {
    progress.start();
    const finding: HumanLensFinding = {
      id: 'f1',
      severity: 'warning',
      category: 'geometry',
      message: 'Test finding',
    };
    progress.addFinding(finding);
    const state = progress.getState();
    expect(state.isDegraded).toBe(true);
    expect(state.findings).toHaveLength(1);
  });

  it('applyRepair records repair', () => {
    progress.start();
    progress.applyRepair({ findingId: 'f1', action: 'fix geometry', status: 'completed' });
    const state = progress.getState();
    expect(state.repairs).toHaveLength(1);
  });

  it('getPhaseConfig returns correct config', () => {
    const config = HumanLensProgress.getPhaseConfig('planning');
    expect(config).toBeDefined();
    expect(config?.label).toBe('Planning your world');
  });
});

describe('HumanLensProgressUI', () => {
  let progress: HumanLensProgress;
  let container: HTMLElement;

  beforeEach(() => {
    progress = new HumanLensProgress();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('creates UI elements', () => {
    const ui = new HumanLensProgressUI(progress, container);
    expect(container.querySelector('.ww-humanlens-progress')).toBeTruthy();
    ui.dispose();
  });

  it('dispose removes elements', () => {
    const ui = new HumanLensProgressUI(progress, container);
    ui.dispose();
    expect(container.querySelector('.ww-humanlens-progress')).toBeFalsy();
  });
});

describe('createHumanLensSystem', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('creates progress and ui', () => {
    const { progress, ui } = createHumanLensSystem(container);
    expect(progress).toBeInstanceOf(HumanLensProgress);
    expect(ui).toBeInstanceOf(HumanLensProgressUI);
    ui.dispose();
  });
});