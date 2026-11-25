# HUMANOVA / NOVA — Integration Contract for Kiro

This document specifies how the HUMANOVA tour system connects to the existing
WORLDWEAVER engine. The UX agent owns the tour system (`src/nova/`); the engine
agent owns the implementation of the integration hooks.

## 1. Integration interface (`EngineIntegration`)

Defined in `src/nova/novaTypes.ts`, implemented in `src/nova/integration.ts`.
The engine agent replaces the stub methods with real engine calls.

```ts
export interface EngineIntegration {
  openExample(exampleId: string): Promise<IntegrationResult>;
  openAIWorldStudio(prompt: string): Promise<IntegrationResult>;
  startGenerationRequest(prompt: string): Promise<IntegrationResult>;
  returnToHumanoid(): Promise<IntegrationResult>;
  preserveTourProgress(): void;
}
```

## 2. What the engine agent must implement

| Method | Engine action | Notes |
|---|---|---|
| `openExample(exampleId)` | Load example world by id into the session (e.g. `loadWorld(exampleId)`) | Pause tour, preserve progress |
| `openAIWorldStudio(prompt)` | Open AI World Studio with pre-filled editable prompt | Never fake generation |
| `startGenerationRequest(prompt)` | Genuine world-generation request through existing engine (`/api/director`) | Never mock success |
| `returnToHumanoid()` | Restore tour context, re-show NOVA and tour UI | Restore preserved progress |
| `preserveTourProgress()` | Snapshot current tour index, destination, state | Called before external experience |

## 3. What the engine agent must NOT do

- Do not create a second world-generation engine
- Do not fake successful generation results
- Do not modify `src/nova/` files (UX-owned)
- Do not modify `src/ui/` files (UX-owned from previous sprint)
- Do not modify `main.ts` without coordinating with the UX agent

## 4. Tour progress preservation

The tour controller exposes:
- `getState()` — returns `{ status, currentIndex, currentDestination, isMuted, showSubtitles, progress }`
- `pause()` / `resume()` — for suspending/resuming during external experiences
- `exit()` — for clean teardown

The engine agent should call `preserveTourProgress()` before launching an external experience and `returnToHumanoid()` when returning.

## 5. Renderer integration points (SceneRenderer)

Added to `src/render/SceneRenderer.ts`:

| Method | Purpose |
|---|---|
| `flyToPosition(position, target, seconds)` | Smooth camera move for tour transitions |
| `addPresentationObject(obj)` | Add NOVA (or other presentation object) to the render scene |
| `removePresentationObject(obj)` | Remove presentation object from the render scene |

The tour system calls `flyToPosition` for camera transitions between destinations. NOVA is added as a presentation object (not a World entity).

## 6. File ownership

| File | Owner | Can engine agent edit? |
|---|---|---|
| `src/nova/**` | UX agent | No |
| `src/render/SceneRenderer.ts` | Render agent (Kilo) | Yes — already modified |
| `src/main.ts` | Shared | Coordinate with UX agent |
| `src/nova/integration.ts` | UX agent (interface), Engine agent (impl) | Implementation only |
| `src/ui/**` | UX agent | No |

## 7. Testing

Run `npx vitest run src/nova/` — all 33 NOVA tests pass.
Run `npx tsc --noEmit` — typecheck clean.

## 8. Remaining blockers (owner action)

| Blocker | Required action |
|---|---|
| NOVA final character | Source rigged GLTF from Mixamo/Quaternius/Sketchfab (free, CC0 preferred) |
| Voice samples | Install Python + torch + Kokoro-82M, generate 4 voice samples, owner selects one |
| FFmpeg | Install FFmpeg for audio optimization |
| Engine integration | Engine agent implements `EngineIntegration` stub methods |
| Visual approval | Owner verifies NOVA appearance against approved reference image |
