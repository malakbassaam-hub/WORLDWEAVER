# Submission facts and engineering judgment

Checked December 2, 2026 against the [official Kiroween 2026 rules](https://kiroween.devpost.com/rules).
Deadline: December 4 at 14:00 PST, which is December 5 at 01:00 in Riyadh.
Kiro use must be substantive. A public, open-source GitHub repository must include
root `.kiro`, runnable source/assets/instructions, and a Kiro-use write-up. Supply
a functioning application URL and a public YouTube demo under three minutes.
Disclose incorporated pre-existing work. The five equally weighted criteria are
impact, technological implementation, design, innovation, and presentation.
Personal eligibility and the owner's submission have not been audited.

## Feature selection

| Candidate | Evidence inspected | Decision in this rescue |
|---|---|---|
| World Morph | `src/director/morph.ts`, `docs/world-morph/KILO_HANDOFF.md` | Existing WorldStore/pins/transition contract needs a new renderer adapter; defer. |
| Parallel Futures | `src/core/futures.ts`, `src/director/futures.ts` and old UI contract | Implement a smaller, fully working spec branch with prompts/seeds/save/return; render one world at a time. |
| Causal Ledger | `src/core/ledger.ts`, ledger/futures UI handoff | Preserve existing source; new SceneSpec mutations are not old event-ledger records. Do not claim integration. |
| HumanLens | Capture/orchestrator handoff and server code | Requires live model review plus validated new captures/repair mapping; do not expose an unverified control. |
| Image-to-World | `server/director/imageWorld.ts` | Existing API is useful; new renderer's smaller vocabulary needs dedicated image acceptance. Preserve and defer. |

## Independent judgment

The complete local journey is demonstrable: describe, generate, explore, branch,
return, save, reload and export. The value for a novice is creating a usable scene
without writing modeling code. The strongest remaining weaknesses are mixed
vegetation/material art direction, modest architectural breadth and an unverified
live AI demonstration. Resolve these through real inspection and the secure live
test, not feature-count claims or inflated judging scores. Hardware FPS, owner art
acceptance and final studio integration remain gates before submission readiness.

Existing Kiro evidence is in `docs/submission/KIRO_EVIDENCE_PACK.md` and `.kiro`.
Audit its original commits; do not attribute Codex rescue work to Kiro or invent
hooks, prompts, agent activity, usage statistics or award probabilities.

## Asset provenance

PBR textures and Alpine HDR are [Poly Haven CC0](https://polyhaven.com/license);
their individual pages follow `https://polyhaven.com/a/<asset-id>` and the selected
IDs/download procedure are in `scripts/fetch-rescue-assets.mjs`. Existing provenance
is also preserved in `docs/photoreal/ASSET_MANIFEST.json`.
The selected conifer and colormap come from [Kenney's official Mini Arena sample](https://github.com/KenneyNL/Starter-Kit-Basic-Scene/tree/main/sample/Mini%20Arena),
with the creator's CC0 license bundled in `assets/KENNEY-LICENSE.txt`. Water normals
come from [Three.js examples](https://github.com/mrdoob/three.js/tree/dev/examples/textures/water);
the package includes Three.js's MIT license. `dist-rescue/ASSET_MANIFEST.json` records
the exact packaged file hashes. No paid asset, service or new dependency was added.
