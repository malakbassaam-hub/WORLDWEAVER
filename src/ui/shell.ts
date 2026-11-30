import { h, icon, type ICONS } from './dom';

export type ViewMode = 'studio' | 'immersive';
export type ToolId = 'aiWorldStudio' | 'livingCharacters' | 'parallelFutures' | 'causalLedger' | 'explore' | null;

export interface TopbarHandlers {
  undo(): void;
  redo(): void;
  resetCamera(): void;
  toggleQuality(): void;
  toggleMode(): void;
  showHelp(): void;
  toggleTools(): void;
  saveWorld(): void;
  restoreWorld(): void;
  exportWorld(): void;
  exportGlb(): void;
  importWorld(): void;
  renameWorld(name: string): void;
}

/** Studio frame: viewport-first with a single primary tool panel at a time. */
export class StudioShell {
  readonly root: HTMLElement;
  readonly viewport: HTMLElement;
  readonly topToolbar: HTMLElement;
  readonly panelArea: HTMLElement;
  readonly panelContent: HTMLElement;
  readonly topbar: HTMLElement;
  private worldTitle: HTMLSpanElement;
  private renameInput: HTMLInputElement | null = null;
  private readonly stats: HTMLElement;
  private readonly tooltip: HTMLElement;
  private readonly toastHost: HTMLElement;
  private readonly loader: HTMLElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly qualityBtn: HTMLButtonElement;
  private readonly modeBtn: HTMLButtonElement;
  private readonly toolsToggleBtn: HTMLButtonElement;
  private readonly saveBtn: HTMLButtonElement;
  private readonly restoreBtn: HTMLButtonElement;
  private readonly exportBtn: HTMLButtonElement;
  private readonly glbBtn: HTMLButtonElement;
  private readonly importBtn: HTMLButtonElement;
  private readonly immersiveExitBtn: HTMLButtonElement;
  private readonly immersiveResetBtn: HTMLButtonElement;
  private readonly immersiveHelpBtn: HTMLButtonElement;
  private readonly immersiveControls: HTMLElement;
  private readonly helpPopover: HTMLElement;
  private toastTimer = 0;
  private mode: ViewMode = 'studio';
  private activeTool: ToolId = null;
  private toolsVisible = true;

  constructor(host: HTMLElement, world: { name: string; seed: number }, handlers: TopbarHandlers) {
    this.viewport = h('div', { class: 'ww-viewport' });
    this.stats = h('div', { class: 'ww-stats', attrs: { 'aria-live': 'off' } });
    this.tooltip = h('div', { class: 'ww-tooltip', attrs: { role: 'tooltip' } });
    this.toastHost = h('div', { class: 'ww-toast-host', attrs: { 'aria-live': 'polite' } });
    this.loader = h('div', { class: 'ww-loader' }, [
      h('div', { class: 'ww-loader-mark' }, [icon('logo', 'ww-icon is-xl')]),
      h('p', { text: 'Weaving world…' }),
    ]);

    // ---- Compact top toolbar: Save, Restore, Export, Import, Undo, Redo ----
    this.saveBtn = h('button', { class: 'ww-toolbar-btn', title: 'Save world (Ctrl+S)', attrs: { type: 'button', 'aria-label': 'Save world' }, on: { click: handlers.saveWorld } }, [icon('ledger'), h('span', { text: 'Save' })]);
    this.restoreBtn = h('button', { class: 'ww-toolbar-btn', title: 'Restore local save', attrs: { type: 'button', 'aria-label': 'Restore world' }, on: { click: handlers.restoreWorld } }, [icon('camera'), h('span', { text: 'Restore' })]);
    this.exportBtn = h('button', { class: 'ww-toolbar-btn', title: 'Export world file', attrs: { type: 'button', 'aria-label': 'Export world' }, on: { click: handlers.exportWorld } }, [icon('expand'), h('span', { text: 'Export' })]);
    this.glbBtn = h('button', { class: 'ww-toolbar-btn', title: 'Download 3D model (.glb)', attrs: { type: 'button', 'aria-label': 'Download GLB' }, on: { click: handlers.exportGlb } }, [icon('cube'), h('span', { text: 'GLB' })]);
    this.importBtn = h('button', { class: 'ww-toolbar-btn', title: 'Import world file', attrs: { type: 'button', 'aria-label': 'Import world' }, on: { click: handlers.importWorld } }, [icon('compress'), h('span', { text: 'Import' })]);
    this.undoBtn = h('button', { class: 'ww-toolbar-btn', title: 'Undo (Ctrl+Z)', attrs: { type: 'button', 'aria-label': 'Undo' }, on: { click: handlers.undo } }, [icon('undo'), h('span', { text: 'Undo' })]);
    this.redoBtn = h('button', { class: 'ww-toolbar-btn', title: 'Redo (Ctrl+Shift+Z)', attrs: { type: 'button', 'aria-label': 'Redo' }, on: { click: handlers.redo } }, [icon('redo'), h('span', { text: 'Redo' })]);

    this.topToolbar = h('div', { class: 'ww-top-toolbar' }, [
      h('div', { class: 'ww-toolbar-group' }, [this.saveBtn, this.restoreBtn, this.exportBtn, this.glbBtn, this.importBtn]),
      h('div', { class: 'ww-toolbar-divider' }),
      h('div', { class: 'ww-toolbar-group' }, [this.undoBtn, this.redoBtn]),
    ]);

    this.worldTitle = h('span', { class: 'ww-world-title', text: world.name, attrs: { title: 'Double-click to rename this world' }, on: { dblclick: () => this.beginRename(handlers.renameWorld) } });
    this.topbar = h('header', { class: 'ww-topbar ww-glass' }, [
      h('div', { class: 'ww-brand' }, [
        icon('logo', 'ww-icon is-brand'),
        h('span', { class: 'ww-brand-name', text: 'WORLDWEAVER' }),
        h('span', { class: 'ww-brand-sub', text: 'Experience before you commit.' }),
      ]),
      h('div', { class: 'ww-topbar-world' }, [
        this.worldTitle,
        h('span', { class: 'ww-chip', text: `seed ${world.seed}` }),
        h('span', { class: 'ww-chip is-phase', text: 'Phase 2 · AI World Director' }),
      ]),
      h('div', { class: 'ww-topbar-actions' }, [
        this.qualityBtn = h('button', { class: 'ww-btn is-ghost', attrs: { type: 'button' }, on: { click: handlers.toggleQuality } }),
        h('span', { class: 'ww-divider' }),
        this.toolsToggleBtn = h('button', { class: 'ww-icon-btn', title: 'Hide Tools (T)', attrs: { type: 'button', 'aria-label': 'Toggle tool dock visibility', 'aria-pressed': 'false' }, on: { click: handlers.toggleTools } }, [icon('panelLeft')]),
        this.modeBtn = h('button', { class: 'ww-btn is-ghost', title: 'Explore World', attrs: { type: 'button', 'aria-label': 'Enter immersive explore mode' }, on: { click: handlers.toggleMode } }, [icon('expand'), h('span', { text: 'Explore World' })]),
        h('button', { class: 'ww-icon-btn', title: 'Camera Controls (?)', attrs: { type: 'button', 'aria-label': 'Show camera controls help' }, on: { click: handlers.showHelp } }, [icon('help')]),
      ]),
    ]);

    // ---- Primary navigation: exactly 5 tools ----
    this.panelContent = h('div', { class: 'ww-panel-content' });
    this.panelArea = h('aside', { class: 'ww-panel-area', attrs: { 'aria-hidden': 'true' } }, [
      this.panelContent,
    ]);

    // Immersive controls
    this.immersiveExitBtn = h('button', { class: 'ww-btn is-primary', attrs: { type: 'button', 'aria-label': 'Exit immersive mode' }, on: { click: handlers.toggleMode } }, [icon('compress'), h('span', { text: 'Exit Explore' })]);
    this.immersiveResetBtn = h('button', { class: 'ww-btn is-ghost', title: 'Reset camera (Home)', attrs: { type: 'button', 'aria-label': 'Reset camera to default view' }, on: { click: handlers.resetCamera } }, [icon('camera'), h('span', { text: 'Reset View' })]);
    this.immersiveHelpBtn = h('button', { class: 'ww-icon-btn', title: 'Camera Controls (?)', attrs: { type: 'button', 'aria-label': 'Show camera controls help' }, on: { click: handlers.showHelp } }, [icon('help')]);

    this.immersiveControls = h('div', { class: 'ww-immersive-controls' }, [
      this.immersiveExitBtn,
      this.immersiveResetBtn,
      this.immersiveHelpBtn,
    ]);

    // Help popover
    this.helpPopover = h('div', { class: 'ww-help-popover', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Camera controls' } }, [
      h('div', { class: 'ww-help-popover-content' }, [
        h('h3', { text: 'Camera Controls' }),
        h('ul', { class: 'ww-help-list' }, [
          h('li', {}, [h('kbd', { text: 'LMB + Drag' }), h('span', { text: 'Orbit around world' })]),
          h('li', {}, [h('kbd', { text: 'RMB + Drag' }), h('span', { text: 'Pan camera' })]),
          h('li', {}, [h('kbd', { text: 'Wheel' }), h('span', { text: 'Zoom in/out' })]),
          h('li', {}, [h('kbd', { text: 'Click' }), h('span', { text: 'Select object' })]),
          h('li', {}, [h('kbd', { text: 'Double-click' }), h('span', { text: 'Focus & orbit object' })]),
          h('li', {}, [h('kbd', { text: 'F' }), h('span', { text: 'Frame selected object' })]),
          h('li', {}, [h('kbd', { text: 'Home' }), h('span', { text: 'Reset camera view' })]),
          h('li', {}, [h('kbd', { text: 'Esc' }), h('span', { text: 'Deselect / Exit immersive' })]),
        ]),
        h('button', { class: 'ww-btn is-primary', attrs: { type: 'button' }, on: { click: () => this.hideHelpPopover() } }, [h('span', { text: 'Got it' })]),
      ]),
      h('div', { class: 'ww-help-popover-backdrop', attrs: { 'aria-hidden': 'true' }, on: { click: () => this.hideHelpPopover() } }),
    ]);

    this.root = h('div', { class: 'ww-studio' }, [
      this.topToolbar,
      this.viewport,
      h('div', { class: 'ww-vignette', attrs: { 'aria-hidden': 'true' } }),
      this.topbar,
      this.panelArea,
      this.immersiveControls,
      this.helpPopover,
      this.tooltip,
      this.toastHost,
      this.loader,
    ]);
    host.replaceChildren(this.root);
  }

  /** Register a primary tool panel. Only one may be active at a time. */
  registerTool(tool: { id: Extract<ToolId, string>; label: string; iconName: keyof typeof ICONS; element: HTMLElement }): void {
    const btn = h('button', {
      class: 'ww-tool-btn',
      title: tool.label,
      attrs: {
        type: 'button',
        role: 'tab',
        'aria-selected': 'false',
        'aria-controls': `panel-${tool.id}`,
        'data-tool': tool.id,
      },
      on: {
        click: () => this.setActiveTool(tool.id as ToolId),
      },
    }, [
      icon(tool.iconName),
      h('span', { class: 'ww-tool-label', text: tool.label }),
    ]);
    this.panelContent.append(btn);
    tool.element.setAttribute('role', 'tabpanel');
    tool.element.setAttribute('id', `panel-${tool.id}`);
    tool.element.setAttribute('aria-hidden', 'true');
    tool.element.hidden = true;
    this.panelContent.append(tool.element);
  }

  /** Set the active tool (opens its panel). Only one panel open at a time. */
  setActiveTool(toolId: ToolId): void {
    if (this.activeTool === toolId) {
      this.setActiveTool(null);
      return;
    }
    this.activeTool = toolId;
    this.updateToolNav();
    this.updatePanelArea();
    this.updateAria();
  }

  getActiveTool(): ToolId {
    return this.activeTool;
  }

  /** Toggle tool dock visibility. */
  setToolsVisible(visible: boolean): void {
    this.toolsVisible = visible;
    this.root.classList.toggle('tools-hidden', !visible);
    this.toolsToggleBtn.setAttribute('aria-pressed', String(visible));
    this.toolsToggleBtn.title = visible ? 'Hide Tools (T)' : 'Show Tools (T)';
    this.toolsToggleBtn.replaceChildren(icon(visible ? 'panelLeft' : 'panelRight'));
  }

  private updateToolNav(): void {
    for (const btn of this.panelContent.querySelectorAll<HTMLButtonElement>('.ww-tool-btn')) {
      const toolId = btn.dataset.tool as ToolId;
      const isActive = toolId === this.activeTool;
      btn.setAttribute('aria-selected', String(isActive));
      btn.classList.toggle('is-active', isActive);
    }
    for (const panel of this.panelContent.querySelectorAll<HTMLElement>('[role="tabpanel"]')) {
      const isActive = panel.id === `panel-${this.activeTool}`;
      panel.hidden = !isActive;
      panel.setAttribute('aria-hidden', String(!isActive));
    }
  }

  private updatePanelArea(): void {
    const hasActiveTool = this.activeTool !== null;
    this.panelArea.classList.toggle('is-open', hasActiveTool);
    this.panelArea.setAttribute('aria-hidden', String(!hasActiveTool));
    this.root.classList.toggle('has-active-tool', hasActiveTool);
  }

  private updateAria(): void {
    this.root.classList.toggle('has-active-tool', this.activeTool !== null);
  }

  setHistory(canUndo: boolean, canRedo: boolean): void {
    this.undoBtn.disabled = !canUndo;
    this.redoBtn.disabled = !canRedo;
  }

  /** Updates the topbar world title (after a rename, restore or import). Skipped while an inline rename is being typed. */
  setWorldName(name: string): void {
    if (this.renameInput) return;
    this.worldTitle.textContent = name;
  }

  /** Swaps the world title for an inline text input. Enter/blur commits, Escape cancels. */
  private beginRename(commit: (name: string) => void): void {
    if (this.renameInput) return;
    const current = this.worldTitle.textContent ?? '';
    const input = h('input', { class: 'ww-world-rename', attrs: { type: 'text', 'aria-label': 'World name', maxlength: '80', value: current } }) as HTMLInputElement;
    this.renameInput = input;
    this.worldTitle.replaceChildren(input);
    input.focus();
    input.select();
    let finished = false;
    const finish = (save: boolean) => {
      if (finished) return;
      finished = true;
      const value = input.value.trim();
      this.renameInput = null;
      if (save && value && value !== current) commit(value);
      else this.worldTitle.textContent = current;
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
  }

  setQualityLabel(mode: 'cinematic' | 'performance' | 'unavailable'): void {
    this.qualityBtn.replaceChildren(icon('gauge'), h('span', { text: mode === 'cinematic' ? 'Cinematic' : mode === 'performance' ? 'Performance' : 'Renderer off' }));
    this.qualityBtn.title = mode === 'cinematic' ? 'Bloom, shadows and high resolution. Click for Performance.' : 'Lower GPU load. Click for Cinematic.';
    this.qualityBtn.disabled = mode === 'unavailable';
  }

  setStats(text: string): void {
    this.stats.textContent = text;
  }

  setMode(mode: ViewMode): void {
    this.mode = mode;
    const isImmersive = mode === 'immersive';
    this.root.classList.toggle('is-immersive', isImmersive);
    this.modeBtn.replaceChildren(
      icon(isImmersive ? 'compress' : 'expand'),
      h('span', { text: isImmersive ? 'Exit Explore' : 'Explore World' })
    );
    this.modeBtn.title = isImmersive ? 'Exit immersive explore mode' : 'Enter immersive explore mode';
    this.modeBtn.setAttribute('aria-label', isImmersive ? 'Exit immersive explore mode' : 'Enter immersive explore mode');

    this.topbar.style.display = isImmersive ? 'none' : '';
    this.panelArea.style.display = isImmersive ? 'none' : '';
    this.immersiveControls.style.display = isImmersive ? 'flex' : 'none';
    this.helpPopover.classList.remove('is-visible');

    if (isImmersive) {
      this.activeTool = null;
      this.updateToolNav();
      this.updatePanelArea();
      this.updateAria();
    }
  }

  getMode(): ViewMode {
    return this.mode;
  }

  getToolsVisible(): boolean {
    return this.toolsVisible;
  }

  showTooltip(text: string | null, x: number, y: number): void {
    if (!text) {
      this.tooltip.classList.remove('is-visible');
      return;
    }
    this.tooltip.textContent = text;
    this.tooltip.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 16)}px)`;
    this.tooltip.classList.add('is-visible');
  }

  toast(message: string, tone: 'info' | 'warn' = 'info'): void {
    window.clearTimeout(this.toastTimer);
    this.toastHost.replaceChildren(h('div', { class: `ww-toast ww-glass is-${tone}`, text: message }));
    this.toastTimer = window.setTimeout(() => this.toastHost.replaceChildren(), 3800);
  }

  showHelpPopover(): void {
    this.helpPopover.classList.add('is-visible');
    const focusable = this.helpPopover.querySelector('button');
    if (focusable) (focusable as HTMLElement).focus();
  }

  hideHelpPopover(): void {
    this.helpPopover.classList.remove('is-visible');
  }

  ready(): void {
    this.loader.classList.add('is-done');
    window.setTimeout(() => this.loader.remove(), 900);
  }

  showFallback(title: string, message: string): void {
    this.viewport.replaceChildren(
      h('div', { class: 'ww-fallback ww-glass', attrs: { role: 'alert' } }, [
        h('h2', { text: title }),
        h('p', { text: message }),
        h('p', { class: 'ww-note', text: 'Enable hardware acceleration in your browser settings, update graphics drivers, or try a recent Chrome, Edge or Firefox. Panels still work.' }),
      ]),
    );
    this.ready();
  }

  hideFallback(canvas: HTMLCanvasElement): void {
    this.viewport.replaceChildren(canvas);
  }
}
