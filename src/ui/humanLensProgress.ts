// Vendored UNMODIFIED from branch ux-sprint-1124 (Kilo's HumanLens progress UI, commit 08d0141 / a6de431), authored in this repository (MIT, Malak Bassam Abdulghani).
import type { ICONS } from './dom';

export type HumanLensPhase =
  | 'understanding'
  | 'planning'
  | 'building'
  | 'technical-validation'
  | 'humanlens-review'
  | 'refining'
  | 'final-review'
  | 'ready'
  | 'error';

export interface HumanLensPhaseConfig {
  readonly id: HumanLensPhase;
  readonly label: string;
  readonly icon: keyof typeof ICONS;
  readonly description: string;
  readonly estimatedDuration?: number; // seconds
}

export const HUMAN_LENS_PHASES: readonly HumanLensPhaseConfig[] = [
  {
    id: 'understanding',
    label: 'Understanding your vision',
    icon: 'focus',
    description: 'Analyzing your prompt and identifying key requirements',
  },
  {
    id: 'planning',
    label: 'Planning your world',
    icon: 'hierarchy',
    description: 'Creating a structured blueprint with spatial layout',
  },
  {
    id: 'building',
    label: 'Building your world',
    icon: 'director',
    description: 'Procedurally generating terrain, structures, and details',
  },
  {
    id: 'technical-validation',
    label: 'Technical validation',
    icon: 'focus',
    description: 'Checking geometry, collisions, reachability, and performance',
  },
  {
    id: 'humanlens-review',
    label: 'HumanLens visual review',
    icon: 'eye',
    description: 'AI visual assessment for quality, coherence, and aesthetics',
  },
  {
    id: 'refining',
    label: 'Refining your world',
    icon: 'redo',
    description: 'Applying corrections and enhancements from review',
  },
  {
    id: 'final-review',
    label: 'Final quality review',
    icon: 'focus',
    description: 'Comprehensive final assessment before delivery',
  },
  {
    id: 'ready',
    label: 'Your world is ready',
    icon: 'camera',
    description: 'World generation complete — ready to explore',
  },
  {
    id: 'error',
    label: 'Generation failed',
    icon: 'help',
    description: 'An error occurred during generation',
  },
];

export interface HumanLensEvent {
  readonly type: 'phase-started' | 'phase-completed' | 'phase-failed' | 'progress' | 'review-finding' | 'repair-applied' | 'cancelled';
  readonly phase: HumanLensPhase;
  readonly progress?: number; // 0-1
  readonly message?: string;
  readonly finding?: HumanLensFinding;
  readonly findingId?: string;
  readonly error?: Error;
}

export interface HumanLensFinding {
  readonly id: string;
  readonly severity: 'info' | 'warning' | 'critical';
  readonly category: 'geometry' | 'accessibility' | 'aesthetics' | 'performance' | 'coherence';
  readonly message: string;
  readonly location?: { x: number; y: number; z: number };
  readonly suggestedRepair?: string;
}

export interface HumanLensRepair {
  readonly findingId: string;
  readonly action: string;
  readonly status: 'pending' | 'applying' | 'completed' | 'failed';
}

export interface HumanLensState {
  readonly currentPhase: HumanLensPhase;
  readonly phaseProgress: number; // 0-1
  readonly overallProgress: number; // 0-1
  readonly isActive: boolean;
  readonly isCancelled: boolean;
  readonly isDegraded: boolean; // review passed with warnings
  readonly findings: readonly HumanLensFinding[];
  readonly repairs: readonly HumanLensRepair[];
  readonly startTime: number;
  readonly estimatedCompletion?: number;
}

export type HumanLensListener = (event: HumanLensEvent) => void;

export class HumanLensProgress {
  private state: HumanLensState = {
    currentPhase: 'understanding',
    phaseProgress: 0,
    overallProgress: 0,
    isActive: false,
    isCancelled: false,
    isDegraded: false,
    findings: [],
    repairs: [],
    startTime: 0,
  };

  private listeners = new Set<HumanLensListener>();
  private animationFrame: number | null = null;

  constructor() {}

  /** Start the generation process. */
  start(): void {
    this.state = {
      ...this.state,
      currentPhase: 'understanding',
      phaseProgress: 0,
      overallProgress: 0,
      isActive: true,
      isCancelled: false,
      isDegraded: false,
      findings: [],
      repairs: [],
      startTime: Date.now(),
    };
    this.emit({ type: 'phase-started', phase: 'understanding' });
    this.tick();
  }

  /** Cancel the generation. */
  cancel(): void {
    this.state = { ...this.state, isActive: false, isCancelled: true };
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.emit({ type: 'cancelled', phase: this.state.currentPhase });
  }

  /** Mark current phase as complete and advance to next. */
  completePhase(): void {
    const phaseIndex = HUMAN_LENS_PHASES.findIndex((p) => p.id === this.state.currentPhase);
    const nextIndex = phaseIndex + 1;

    if (nextIndex >= HUMAN_LENS_PHASES.length) {
      this.complete();
      return;
    }

    const nextPhaseConfig = HUMAN_LENS_PHASES[nextIndex];
    if (!nextPhaseConfig) {
      this.complete();
      return;
    }

    const nextPhase = nextPhaseConfig.id;

    // If advancing to 'ready' phase, complete the process
    if (nextPhase === 'ready') {
      this.complete();
      return;
    }

    // 'ready' phase (index 7) is the final successful phase; 'error' (index 8) is not part of normal progression
    const finalPhaseIndex = HUMAN_LENS_PHASES.findIndex((p) => p.id === 'ready');
    const denominator = finalPhaseIndex > 0 ? finalPhaseIndex : HUMAN_LENS_PHASES.length - 1;
    const overallProgress = Math.min(1, nextIndex / denominator);

    this.state = {
      ...this.state,
      currentPhase: nextPhase,
      phaseProgress: 0,
      overallProgress,
    };
    this.emit({ type: 'phase-completed', phase: nextPhase });
  }

  /** Complete the entire process. */
  complete(degraded = false): void {
    this.state = {
      ...this.state,
      currentPhase: 'ready',
      phaseProgress: 1,
      overallProgress: 1,
      isActive: false,
      isDegraded: degraded,
    };
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.emit({ type: 'phase-completed', phase: 'ready' });
  }

  /** Report an error and transition to error state. */
  error(error: Error): void {
    this.state = {
      ...this.state,
      currentPhase: 'error',
      isActive: false,
    };
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.emit({ type: 'phase-failed', phase: 'error', error });
  }

  /** Update progress within current phase (0-1). */
  setPhaseProgress(progress: number): void {
    const clamped = Math.max(0, Math.min(1, progress));
    this.state = {
      ...this.state,
      phaseProgress: clamped,
      overallProgress: this.calculateOverallProgress(clamped),
    };
    this.emit({ type: 'progress', phase: this.state.currentPhase, progress: clamped });
  }

  /** Add a review finding. */
  addFinding(finding: HumanLensFinding): void {
    this.state = {
      ...this.state,
      findings: [...this.state.findings, finding],
      isDegraded: true,
    };
    this.emit({ type: 'review-finding', phase: this.state.currentPhase, finding });
  }

  /** Record a repair action. */
  applyRepair(repair: HumanLensRepair): void {
    this.state = {
      ...this.state,
      repairs: [...this.state.repairs, repair],
    };
    this.emit({ type: 'repair-applied', phase: this.state.currentPhase, findingId: repair.findingId });
  }

  /** Get current state snapshot. */
  getState(): HumanLensState {
    return { ...this.state };
  }

  /** Subscribe to events. */
  onEvent(listener: HumanLensListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Get phase configuration. */
  static getPhaseConfig(phase: HumanLensPhase): HumanLensPhaseConfig | undefined {
    return HUMAN_LENS_PHASES.find((p) => p.id === phase);
  }

  /** Get all phase configurations. */
  static getAllPhases(): readonly HumanLensPhaseConfig[] {
    return HUMAN_LENS_PHASES;
  }

  private calculateOverallProgress(phaseProgress: number): number {
    const phaseIndex = HUMAN_LENS_PHASES.findIndex((p) => p.id === this.state.currentPhase);
    const baseProgress = phaseIndex / (HUMAN_LENS_PHASES.length - 1);
    const phaseWeight = 1 / (HUMAN_LENS_PHASES.length - 1);
    return Math.min(1, baseProgress + phaseProgress * phaseWeight);
  }

  private tick(): void {
    if (!this.state.isActive || this.state.isCancelled) return;

    // Auto-advance phase progress for demo purposes
    // In real usage, this would be driven by actual engine events
    this.animationFrame = requestAnimationFrame(() => this.tick());
  }

  private emit(event: HumanLensEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Listener errors must not break the progress system
      }
    }
  }
}

/**
 * HumanLensProgressUI - Visual component for displaying generation progress.
 */
export class HumanLensProgressUI {
  private readonly container: HTMLElement;
  private readonly progress: HumanLensProgress;
  private readonly root: HTMLElement;
  private readonly phaseElements: Map<HumanLensPhase, HTMLElement> = new Map();
  private unsubscribe: (() => void) | null = null;

  constructor(progress: HumanLensProgress, host: HTMLElement) {
    this.progress = progress;
    this.container = host;
    this.root = this.createRoot();
    this.container.appendChild(this.root);

    this.unsubscribe = this.progress.onEvent((event) => this.handleEvent(event));
    this.render();
  }

  private createRoot(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'ww-humanlens-progress';
    el.style.cssText = `
      font-family: system-ui, sans-serif;
      max-width: 480px;
      background: var(--ww-bg-elevated, #1e1e1e);
      border: 1px solid var(--ww-border, #333);
      border-radius: 12px;
      padding: 16px;
      color: var(--ww-text, #fff);
    `;
    return el;
  }

  private handleEvent(event: HumanLensEvent): void {
    this.render();
    if (event.type === 'review-finding' && event.finding) {
      this.showFindingNotification(event.finding);
    }
  }

  private render(): void {
    const state = this.progress.getState();
    this.root.innerHTML = '';

    // Header
    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;';
    header.innerHTML = `
      <h3 style="margin:0;font-size:16px;font-weight:600;">Generation Progress</h3>
      <span style="font-size:12px;color:var(--ww-text-muted,#888);">${Math.round(state.overallProgress * 100)}%</span>
    `;
    this.root.appendChild(header);

    // Overall progress bar
    const overallBar = document.createElement('div');
    overallBar.style.cssText = `
      height:8px;background:var(--ww-bg,#000);border-radius:4px;overflow:hidden;margin-bottom:16px;
    `;
    const overallFill = document.createElement('div');
    overallFill.style.cssText = `
      height:100%;background:var(--ww-accent,#3b82f6);border-radius:4px;transition:width 0.3s ease;
      width:${state.overallProgress * 100}%;
    `;
    overallBar.appendChild(overallFill);
    this.root.appendChild(overallBar);

    // Phase list
    const phaseList = document.createElement('div');
    phaseList.style.cssText = 'display:flex;flex-direction:column;gap:8px;';
    
    for (const phaseConfig of HumanLensProgress.getAllPhases()) {
      const phaseEl = this.createPhaseElement(phaseConfig, state);
      phaseList.appendChild(phaseEl);
      this.phaseElements.set(phaseConfig.id, phaseEl);
    }
    
    this.root.appendChild(phaseList);

    // Findings section
    if (state.findings.length > 0) {
      const findingsSection = document.createElement('div');
      findingsSection.style.cssText = 'margin-top:16px;padding-top:16px;border-top:1px solid var(--ww-border,#333);';
      findingsSection.innerHTML = '<h4 style="margin:0 0 8px;font-size:13px;">Review Findings</h4>';
      
      const findingsList = document.createElement('div');
      findingsList.style.cssText = 'display:flex;flex-direction:column;gap:8px;';
      
      for (const finding of state.findings) {
        findingsList.appendChild(this.createFindingElement(finding));
      }
      
      findingsSection.appendChild(findingsList);
      this.root.appendChild(findingsSection);
    }
  }

  private createPhaseElement(config: HumanLensPhaseConfig, state: ReturnType<HumanLensProgress['getState']>): HTMLElement {
    const isCurrent = config.id === state.currentPhase;
    const isCompleted = HumanLensProgress.getAllPhases().findIndex((p) => p.id === config.id) < 
                        HumanLensProgress.getAllPhases().findIndex((p) => p.id === state.currentPhase);
    const isError = state.currentPhase === 'error' && config.id === 'error';

    const el = document.createElement('div');
    el.style.cssText = `
      display:flex;align-items:center;gap:12px;padding:10px 12px;
      border-radius:8px;background:${isCurrent ? 'var(--ww-accent-bg,#1e3a5f)' : 'transparent'};
      border:1px solid ${isCurrent ? 'var(--ww-accent,#3b82f6)' : 'var(--ww-border,#333)'};
      transition:all 0.2s ease;
    `;

    const statusIcon = this.getStatusIcon(config.id, state, isCompleted, isError);
    
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex:1;">
        <span style="font-size:18px;">${statusIcon}</span>
        <div>
          <div style="font-weight:${isCurrent ? '600' : '400'};font-size:14px;">${config.label}</div>
          <div style="font-size:11px;color:var(--ww-text-muted,#888);">${config.description}</div>
        </div>
      </div>
      ${isCurrent && state.isActive ? `
        <div style="width:80px;height:4px;background:var(--ww-bg,#000);border-radius:2px;overflow:hidden;">
          <div style="width:${state.phaseProgress * 100}%;height:100%;background:var(--ww-accent,#3b82f6);border-radius:2px;transition:width 0.2s;"></div>
        </div>
      ` : ''}
    `;

    return el;
  }

  private getStatusIcon(phaseId: HumanLensPhase, state: ReturnType<HumanLensProgress['getState']>, isCompleted: boolean, isError: boolean): string {
    if (isError) return '⚠️';
    if (isCompleted) return '✅';
    if (phaseId === state.currentPhase && state.isActive) return '⏳';
    if (phaseId === state.currentPhase && !state.isActive && state.isCancelled) return '⏹️';
    return '⏸️';
  }

  private createFindingElement(finding: HumanLensFinding): HTMLElement {
    const severityColors = {
      info: '#3b82f6',
      warning: '#f59e0b',
      critical: '#ef4444',
    };

    const el = document.createElement('div');
    el.style.cssText = `
      display:flex;align-items:flex-start;gap:10px;padding:10px;
      background:rgba(255,255,255,0.03);border-radius:6px;
      border-left:3px solid ${severityColors[finding.severity]};
    `;
    
    el.innerHTML = `
      <span style="font-size:16px;">${this.getSeverityIcon(finding.severity)}</span>
      <div style="flex:1;">
        <div style="font-size:13px;font-weight:500;">${finding.message}</div>
        <div style="font-size:11px;color:var(--ww-text-muted,#888);margin-top:2px;">
          ${finding.category} ${finding.location ? `· ${finding.location.x.toFixed(1)}, ${finding.location.y.toFixed(1)}, ${finding.location.z.toFixed(1)}` : ''}
        </div>
        ${finding.suggestedRepair ? `<div style="font-size:11px;color:var(--ww-accent,#3b82f6);margin-top:4px;">💡 ${finding.suggestedRepair}</div>` : ''}
      </div>
    `;
    
    return el;
  }

  private getSeverityIcon(severity: string): string {
    switch (severity) {
      case 'info': return 'ℹ️';
      case 'warning': return '⚠️';
      case 'critical': return '🔴';
      default: return '•';
    }
  }

  private showFindingNotification(finding: HumanLensFinding): void {
    // Could add a toast notification here
    console.log('[HumanLens] Review finding:', finding);
  }

  /** Clean up UI and event listeners. */
  dispose(): void {
    this.unsubscribe?.();
    this.root.remove();
  }
}

/**
 * Factory to create a complete HumanLens progress system with UI.
 */
export function createHumanLensSystem(host: HTMLElement): {
  progress: HumanLensProgress;
  ui: HumanLensProgressUI;
} {
  const progress = new HumanLensProgress();
  const ui = new HumanLensProgressUI(progress, host);
  return { progress, ui };
}