# Final integrated product — evidence and release guide

This document describes `final/integrated-studio`, not the historical prototype.
No public deployment, remote push or competition submission has been performed.

Engineering acceptance is PASS for the supported local product. Overall submission
readiness is PARTIAL until owner review, hosting, Kiro evidence corroboration,
video and submission are completed. Public deployment and Docker execution are
UNVERIFIED. These distinctions are deliberate.

## Demonstrable scope

The approved WORLDWEAVER interface now runs the full supported journey: describe
or upload a reference, create, explore, transform, compare alternatives, save and
export. Gemini is a real server-side multimodal director. Local procedural mode
is separately labeled and never presented as an AI response. Both produce the
same strictly validated scene format, with deterministic geometry and terrain.

Six architecture families use different geometry: Alpine chalets, courtyard
homes, coastal houses, timber cabins, modern residences and contemporary villas.
Villas have interlocking wings, glazing, terraces, pools and pergolas. Landscaped
gardens add planted borders and curved entrances. Native plant meshes and distant
forest LOD, flowing water, clouds, time of day and weather support the environment.
The catalog is intentionally bounded to twelve homes plus an optional landmark.

Image guidance accepts PNG/JPEG under 10 MB, prepares at most 1024 px / 2 MB locally,
and uploads only on Create. It interprets recognizable supported features, rather
than reconstructing an image. A photographic Alpine reference and an architectural
villa render produced meaningfully different worlds in actual live tests.

Lighting/weather-only transformations update the current world without replacing
its geometry or terrain. Other supported edits rebuild deterministic geometry
with the same seed. Parallel Futures retains exact original and alternative
specifications. It is design comparison, not a prediction. Browser gallery saves
persist locally; native JSON preserves editability. GLB is static and imports as
an orbitable asset, without terrain walking or procedural editing.

## Actual acceptance evidence

- `product/evidence/integrated-verification.json`: 27 actual integrated checks;
  five live Gemini calls (coastal, villas, Arabic, two image-only requests), each
  HTTP 200 on the first attempt. No recorded responses substitute for live calls.
- `product/evidence/home-regression.json`: full-density approved source versus
  integrated source, 1,296,000 pixels, zero changed world pixels. UI also has zero
  changed pixels after masking only the operational status message. Original
  typography, layout, scene construction and asset bytes are preserved.
- `product/evidence/product-*.png`: actual browser/canvas captures. Failed earlier
  attempts are retained separately; they do not count as passing acceptance.
- `product/evidence/unit-current.json`: 101 focused tests passed, zero failed.
- `product/evidence/featured-verification.json`: four featured checks, no missing
  assets; actual captures inspected. Adaptive Living's coordinate adapter was
  corrected after an initial screenshot exposed an empty opening view despite
  successful asset loads. Final image richness, floor origin and reset checks pass.
- `product/evidence/production-verification.json`: 20 packaged-server checks pass,
  no browser errors or missing assets. Actual Intel UHD D3D11 measurements at
  1440×900: balanced 22.1 FPS, high 22.3 FPS, p95 frame interval 50.1 ms. This does
  not establish a 30 FPS product result or physical-display responsiveness.
- `product/evidence/import-view-verification.json`: two actual packaged GLB import
  checks pass, including exact Reset View and disabled static motion/editing.
- `product/evidence/package-verification.json`: three package checks pass; all
  selected assets are tracked/reproducible, no browser key transport, and the
  standalone server imports only Node built-ins. 128 assets total 58.6 MiB.

The castle is the original developer-authored Crystal Kingdom, with original
geometry, materials, environment and cinematic renderer. It is not an
Image-to-World example. Adaptive Living remains an authored design study; its
accessibility intentions are not certified compliance. The approved workspace at
`WORLDWEAVER-URGENT-UX` is separate and must remain untouched.

## Limitations and independent judge assessment

Tropical islands/palms, arbitrary object synthesis, exact image reconstruction and
generated furnished interiors are unavailable. Unsupported requests are rejected
or explicitly disclosed. Legacy HumanLens, Causal Ledger and World Morph remain
in source but are not connected to the integrated settlement format. No working
control or submission claim is made for them. Gallery is browser-local, with no
account, cloud backup or cross-device sync. Exports are the portable backup.

The strongest demonstration is live reference interpretation followed by an
editable, reproducible world and exact alternative comparison. The result is
stylized real-time graphics, not photorealism. Regular settlement layouts and a
limited catalog remain visible constraints. Automated native-GPU evidence does
not replace the owner's final physical-display and art review.

## Official submission requirements and remaining owner tasks

The [official rules](https://kiroween.devpost.com/rules) were checked December 2,
2026: deadline December 4, 14:00 PST (December 5, 01:00 Riyadh); application access,
public open-source GitHub source with root `.kiro`, runnable assets/instructions,
meaningful Kiro-use write-up, and a public YouTube demonstration under three
minutes. Disclose pre-existing work. Impact, technology, design, innovation and
presentation are equally weighted. Owner eligibility has not been independently
audited. Recheck the official page before submission.

Existing evidence is in `docs/submission/KIRO_EVIDENCE_PACK.md` and `.kiro/`.
The pack is a historical report, not independent proof of every statement it
contains. The owner must corroborate actual Kiro use with real sessions/history
and select only supported claims. This rescue/integration work was performed
with Codex; it must not be relabeled as Kiro work. No Kiro usage was fabricated.

1. Review the actual preview and accept art/interaction on the laptop.
2. Select hosting, approve publication, configure a server-side Gemini key and
   quota, then test the HTTPS URL. Public hosting is unverified until performed.
3. Audit Kiro evidence and disclose prior work/assets/AI assistance accurately.
4. Record the genuine final app, upload a video under three minutes, add access
   and repository URLs, review rules/eligibility, and submit personally.

## Proposed Devpost description

**WORLDWEAVER — Dream it. Create it. Step inside.**

WORLDWEAVER turns a description or reference image into an explorable, editable
3D settlement. Describe an Alpine village in Arabic, imagine a coastal community,
or upload architectural inspiration. A multimodal AI director proposes bounded
scene controls; a deterministic engine builds grounded architecture, vegetation,
paths and animated water. Change the light or landscape, compare Parallel Futures,
return to the original, and keep your world as editable JSON or a static GLB.

We built WORLDWEAVER to make spatial imagination accessible without modeling
software. The most demanding engineering work was connecting natural-language
intent to reliable counts, measured building footprints, exact terrain support,
safe exploration, resource ownership and portable exports. The original Alpine
studio and authored castle remain part of the experience. Our current generator
supports a defined architectural catalog rather than unlimited reconstruction.

Technology: TypeScript, Three.js, Node.js, Gemini, Vite; CC0 Poly Haven and
Quaternius assets with MIT Three.js resources. Add the owner's substantiated Kiro
workflow paragraph from genuine evidence; do not publish an invented placeholder.

## Tomorrow's recording sequence (target 2:40)

| Time | Actual action | Claim supported |
| --- | --- | --- |
| 0:00–0:15 | Original Alpine homepage; one orbit | Preserved identity, live 3D |
| 0:15–0:45 | Gemini: six contemporary villas with landscaped gardens | Actual live director, count and geometry |
| 0:45–1:05 | Street view, walk, show pools and gardens | Explorable generated environment |
| 1:05–1:30 | Upload Alpine photograph and Create | Image inspiration; no reconstruction claim |
| 1:30–1:55 | Transform “at sunset”; Parallel Future, compare, restore | Current-world editing and exact alternatives |
| 1:55–2:15 | Save, reload/open, native export; brief GLB preview | Persistent editable document and portability |
| 2:15–2:30 | Short Arabic generation result; optional coastal cut | Multilingual supported generation |
| 2:30–2:40 | Original featured castle; closing title | Authored showcase, clearly labeled |

Show genuine request/loading/results. Trim waiting in the edit without implying
instantaneous generation. Prefer balanced detail and close unrelated heavy apps.
Keep the server terminal/key out of the recording. Do not record the rescue UI.
