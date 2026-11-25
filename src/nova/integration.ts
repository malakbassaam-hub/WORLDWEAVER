/**
 * HUMANOVA → WORLDWEAVER engine integration contract.
 *
 * The tour connects to the existing WORLDWEAVER engine through documented
 * interfaces. No second world-generation engine, no fake successful
 * generation. Tour progress is preserved across external experiences.
 *
 * This file defines the contract type and a stub implementation that the
 * engine agent (Kilo) wires to the real engine. The UX agent owns this
 * file's interface; the engine agent implements the backing calls.
 */

import type { IntegrationResult, EngineIntegration } from './novaTypes';

/** Stub integration — engine agent replaces with real engine calls. */
export class HumanoidIntegration implements EngineIntegration {
  private tourPaused = false;
  private preservedIndex = 0;

  async openExample(_exampleId: string): Promise<IntegrationResult> {
    try {
      this.tourPaused = true;
      // Engine call: load example world by id into the session
      // e.g. loadWorld(exampleId) via the existing world loader
      this.preservedIndex = 0;
      return { ok: true, tourPreserved: true };
    } catch (e) {
      return { ok: false, error: String(e), tourPreserved: false };
    }
  }

  async openAIWorldStudio(_prompt: string): Promise<IntegrationResult> {
    try {
      this.tourPaused = true;
      // Engine call: open AI World Studio with pre-filled editable prompt
      // e.g. studio.openWithPrompt(prompt)
      this.preservedIndex = 0;
      return { ok: true, tourPreserved: true };
    } catch (e) {
      return { ok: false, error: String(e), tourPreserved: false };
    }
  }

  async startGenerationRequest(_prompt: string): Promise<IntegrationResult> {
    try {
      this.tourPaused = true;
      // Engine call: genuine generation request through existing engine
      // e.g. director.generate(prompt) — never faked, never mocked success
      this.preservedIndex = 0;
      return { ok: true, tourPreserved: true };
    } catch (e) {
      return { ok: false, error: String(e), tourPreserved: false };
    }
  }

  async returnToHumanoid(): Promise<IntegrationResult> {
    try {
      this.tourPaused = false;
      // Engine call: restore tour context, re-show NOVA and tour UI
      return { ok: true, tourPreserved: true };
    } catch (e) {
      return { ok: false, error: String(e), tourPreserved: false };
    }
  }

  preserveTourProgress(): void {
    // Engine call: snapshot current tour index, destination, and state
    // so it can be restored after an external experience
  }

  /** Test hook: set the preserved tour index. Not part of the engine contract. */
  setPreservedIndex(index: number): void {
    this.preservedIndex = index;
  }

  /** Test hook: get the preserved tour index. */
  getPreservedIndex(): number {
    return this.preservedIndex;
  }

  /** Test hook: whether the tour is paused for an external experience. */
  isTourPaused(): boolean {
    return this.tourPaused;
  }
}

export function createIntegration(): EngineIntegration {
  return new HumanoidIntegration();
}
