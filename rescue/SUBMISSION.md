# Submission facts and independent engineering review

Reviewed December 2, 2026 against the [official Kiroween rules](https://kiroween.devpost.com/rules).
Deadline: December 4, 14:00 PST / December 5, 01:00 Riyadh. Required submission
materials include a working application URL, public open-source GitHub source with
root .kiro, runnable assets/instructions, a substantive Kiro-use write-up, and a
public YouTube demonstration under three minutes. Disclose pre-existing work.
The five equally weighted criteria are impact, technological implementation,
design, innovation and presentation. Personal eligibility has not been audited.
No push, publication, deployment or competition submission has been performed.

## Demonstrable scope

The isolated engine implements describe -> generate -> explore -> transform ->
compare alternatives -> save/reload -> editable JSON and static GLB export.
Five architectural families use distinct geometry, including approved chalets,
courtyards, coastal gable/hip houses, timber cabins and modern residences. Three
biomes, seeded terrain, explicit counts up to twelve homes plus a church, connected
paths, professionally modeled vegetation with distance LOD, animated water, lighting
and weather are real renderer controls. A twelve-house coastal request produces
all twelve homes rather than the inherited parser's one/eight-house result.

Image-to-World is implemented with real PNG/JPEG preparation, explicit upload,
closed Gemini scene controls and reference fingerprint provenance. Browser tests
use RECORDED model responses. They establish upload, rendering, safe failures,
persistence and export; they do not establish live visual interpretation quality.
The live text/image checkers currently report BLOCKED before calling a model because
server credentials are absent. Existing credentials must remain server-only.

Current-world transformations retain unspecified controls, seed, reference and a
safe camera pose; invalid/unsupported/cancelled proposals preserve the world.
Parallel Futures is a genuine editable alternate specification with exact return
to the original and persistence. It is not prediction or the legacy event graph.
World Morph, Causal Ledger and HumanLens source remains preserved; no integration
or working product control is claimed for those legacy systems.

## Critical judge review

Impact: the complete local workflow lets a novice build and explore supported
settlements without modeling code. The renderer's vocabulary remains bounded;
castles, tropical islands/palms, arbitrary objects and furnished interiors are not
supported and must not be advertised as successful generation.

Technology: exact CPU terrain, measured full-footprint pads, deterministic layouts,
strict model controls, cancellation, GPU resource disposal, image provenance and
portable exports have concrete regression evidence. Native Intel D3D11 is now
available in the browser harness; final timing and visual records are in QUALITY.md.
Software WebGL remains slow and is disclosed separately. Headless rendering is not
proof of physical-display responsiveness or owner approval.

Design: the new geometry, native plants and distant forest remove the rejected
cone/recolored-Alpine limitation. A-D captures are actually inspected. The result
is a coherent, professionally stylized settlement generator, not photorealism.
Regular settlement rows, limited environmental storytelling and modest catalog
breadth remain visible limitations. Do not inflate scores or award probabilities.

Innovation: Image-to-World plus editable, reproducible alternatives and structured
transformations form the strongest honest demonstration. A polished scene alone
cannot prove genuine model generation; the secure live semantic test remains a
submission gate.

Presentation: use the approved original studio identity and Alpine homepage.
The rescue studio is an engineering harness only. Integrate in an isolated checkout
through YELLOW_INTEGRATION.md after owner acceptance; never replace the approved
workspace with this harness. A public URL and final demonstration are still owner
publication tasks, not completed deliverables.

Existing Kiro evidence: docs/submission/KIRO_EVIDENCE_PACK.md and .kiro. Audit its
real history. This Codex rescue is not new Kiro-use evidence; invent no hooks,
agent actions, statistics or work attribution.

## Selected asset provenance

Runtime vegetation: Quaternius Stylized Nature MegaKit Standard, CC0. Actual source
URLs, SHA-256 hashes and creator license are in rescue/assets/quaternius/MANIFEST.json
and licenses/. Distant tree cards are genuine renders of those same models, with
source/derivative hashes and bake dimensions in impostors/MANIFEST.json. Kenney cone
and damaged optimized fir candidates were rejected and are not runtime vegetation.

PBR textures, sand_01 and the approved Alpine HDR: [Poly Haven CC0](https://polyhaven.com/license),
with selected IDs/downloads in scripts/fetch-rescue-assets.mjs, sand provenance in
rescue/assets/sand_01 and original docs/photoreal/ASSET_MANIFEST.json. Water normals
and the compatible water technique come from [official Three.js examples](https://github.com/mrdoob/three.js/tree/dev/examples/textures/water),
MIT license packaged. The build allowlist emits dist-rescue/ASSET_MANIFEST.json
with exact output hashes/licenses. No paid resource or new infrastructure was added.

## Remaining release gates

- Owner art acceptance and real interactive product review on the target laptop.
- One secure live text test and one image test, followed by inspection of the actual
  generated worlds and semantic fidelity; no keys in chat, Git or VITE variables.
- Isolated integration into the approved interface, rerunning all acceptance checks
  while retaining the approved homepage exactly.
- Owner-controlled public hosting, Kiro evidence audit and sub-three-minute demo.
