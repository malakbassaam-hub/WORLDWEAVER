# WORLDWEAVER — Devpost submission text

**Title:** WORLDWEAVER

**Tagline:** Dream it. Create it. Step inside.

**Elevator pitch:** Turn words or visual inspiration into explorable 3D worlds.
Change their atmosphere, compare Parallel Futures, and save or export your creations.

## Inspiration

Imagining a place is immediate. Building it in traditional 3D tools can take days.
WORLDWEAVER shortens that distance for storytellers, students, designers and curious
people who want to explore an idea before learning a modeling workflow. English,
Arabic and visual references provide different ways into the same creative process.

## What it does

Start in our cinematic Alpine studio. Describe a setting, a community or a fantasy
kingdom, or upload an architectural reference. A real multimodal Gemini director
maps the intent into validated scene controls. The renderer builds a navigable
world with terrain, distinct architectural families, trees, connected paths,
gardens, animated water and changing light. Optional details that the catalog cannot
render are disclosed rather than vetoing the entire scene.

Explore at eye level, transform the current world, compare a quieter Parallel
Future with its exact original, save to a personal browser gallery, or export an
editable JSON document and a static GLB asset. Explicitly labeled Local procedural
generation remains available without a model connection.

## How we built it — Frankenstein

WORLDWEAVER brings together multimodal language interpretation, deterministic
procedural composition and interactive 3D rendering. The AI chooses bounded scene
controls; it never supplies executable code. A Three.js/TypeScript engine places
measured architecture onto an authoritative CPU terrain surface, then applies
vegetation LOD, animated water and lighting. A Node 24 server serves the studio and
same-origin Gemini API, keeping credentials on the server. Vite bundles the product;
licensed CC0 materials and plant assets supply detail without a heavyweight engine.

This combination makes the Frankenstein category appropriate: probabilistic
multilingual/image interpretation drives a reproducible spatial engine, and the
result becomes an editable design that can be explored, compared and exported.
It is one integrated creative application, not a collection of disconnected demos.

## Challenges overcome

The hardest problem was making creative requests useful without pretending the
renderer can do everything. We separated the main subject from optional details,
preserved requested home counts, mapped stylistic equivalents and disclosed
omissions. Exact terrain sampling and measured building footprints resolved
floating or overlapping architecture. Resource ownership, vegetation LOD and GPU
backpressure bounded work on the owner's modest laptop. Images are interpreted
as inspiration, not falsely described as exact reconstruction.

## Accomplishments

Actual live checks produced a detailed twelve-home coastal village, eight Alpine
chalets from Arabic, a fantasy kingdom with a castle and six homes, a castle from
an uploaded reference, and two unfamiliar creative descriptions. The previous
workflow verification covers exploration, transformations, Futures, gallery,
persistence and JSON/GLB portability. The approved Alpine homepage and original
featured castle remain preserved. Reports distinguish live calls, recorded tests,
rendered evidence and deployment evidence.

A fresh anonymous browser on the public Render URL passed sixteen workflow checks,
including four genuine Gemini calls (English, Arabic, actual image upload and a
lighting edit), walking, Futures, persistence and real JSON/GLB downloads. Six
public render screenshots were inspected; no uncaught errors or missing assets
were recorded. Public bundle and private-file route security checks also passed.

## Genuine Kiro contributions

Kiro supplied project steering/specification artifacts and historical domain work.
The explicit Kiro merge `8db8771` credits its World Morph domain implementation,
including presentation/pose contracts, legacy Ledger/Futures projections and
Director/server support. The root `.kiro` directory preserves the actual Alpine
requirements, design, tasks, steering and developer-agent configuration. The
owner's genuine Kiro screenshots are intended for the final video; that recording
is still an owner task.

Read `KIRO_USAGE.md` for verified commits and evidence. Kiro is distinguished from
Kilo and Codex: Codex performed the final rescue, settlement integration, capability
repair, packaging and release audit. Historical source contributions are preserved,
but legacy World Morph, HumanLens and Causal Ledger are not connected controls in
this release. No hooks, usage statistics or unseen sessions are invented.

## Technologies

Kiro; TypeScript; Three.js/WebGL2; Node.js 24; Gemini multimodal structured output;
Vite; Vitest; Playwright; Poly Haven CC0 materials/HDR/furniture; Quaternius CC0
nature assets; Render Free HTTPS hosting with server-side Gemini.

## Creative and social impact

WORLDWEAVER lowers the first barrier to spatial storytelling. Arabic input and
image inspiration make the entry point broader than an English-only prompt box.
Reproducible alternatives encourage experimentation: compare a design, return to
its original, and keep an editable record instead of losing an idea to a screenshot.
Adaptive Living remains an authored accessibility design study, not a compliance
certification or a claim that generated environments meet accessibility codes.

## Future vision

Expand the verified architecture and ecology catalog, improve composition and
asset-level detail, and add richer controlled edits while retaining reproducible
world documents. Cloud sharing and broader object generation are future work,
not features of the submitted release.

## Current limitations and disclosure

The generator has a bounded catalog: up to twelve homes and one castle or church
landmark. It does not synthesize arbitrary objects, exact historical buildings,
furnished interiors or exact image reconstructions. Boats, people, particles and
specialized fantasy details may be omitted with visible notes. Gallery saves are
browser-local. GLB is static; animated water/clouds/wind remain in the studio.

The Alpine homepage and magnificent original Crystal Kingdom are developer-authored
featured worlds. Newly generated castles reuse the original architecture builder
with a new seeded composition; they are not a claim that the original showcase
was generated from a user image. Third-party resources and earlier project work
are disclosed in the repository attribution. Unverified legacy environment models
are excluded from the competition release history and deployment package.

## Submission links

- Source: https://github.com/malakbassaam-hub/WORLDWEAVER/tree/release/competition-2026
- Public demo: https://worldweaver-dgkb.onrender.com (public judge acceptance PASS; see release/STATUS.md).
- Kiro evidence: https://github.com/malakbassaam-hub/WORLDWEAVER/blob/release/competition-2026/KIRO_USAGE.md and https://github.com/malakbassaam-hub/WORLDWEAVER/tree/release/competition-2026/.kiro
- YouTube video: owner records and supplies the final public URL.

The public demo is verified. The owner supplies the video URL, confirms eligibility
and completes the Devpost form personally. Do not submit a placeholder video link.
