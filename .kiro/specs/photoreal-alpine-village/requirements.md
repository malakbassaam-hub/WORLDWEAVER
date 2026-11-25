# Requirements: Photoreal Alpine Village (vertical slice first)

Source: user mission brief "Final autonomous photorealistic production mission"
(2026-11-24) with three photographic references: an English Cotswold lane, a
Swiss river village with flower balconies, and a Swiss village with a stone
bridge, church tower and a rock peak.

## R1 Visual benchmark
WHEN the slice is rendered THEN screenshots at 1920×1080 and 1366×768 SHALL be
compared with every reference, and the result SHALL be reported as PASS only if
it does not read as cartoon, toy-like, low-poly or flat-coloured.

## R2 Real-time, honest rendering
The scene SHALL be real-time three.js geometry. An HDRI may supply sky light and
the far horizon (standard image-based lighting) and SHALL be disclosed as such.
No prerendered video, no photograph presented as 3D geometry.

## R3 Assets
Every asset SHALL be free with a verified license (CC0 or MIT), recorded in
`docs/photoreal/ASSET_MANIFEST.json` with source URL, license, size and
optimisation. Binaries SHALL be reproducible by `scripts/fetch-photoreal-assets.mjs`.

## R4 Architecture
Chalets SHALL have stone plinths, plaster ground floors, timber upper storeys,
deep tiled roof overhangs, beams, windows with frames and shutters, balconies
with flower boxes; a stone church tower with a spire; an arched stone bridge.

## R5 Landscape and water
Valley terrain with textured meadow, rock and snow; fir forests; a transparent
reflective, refractive, flowing river with rocky banks; a waterfall feeding it.

## R6 Interaction
Orbit/zoom/pan exploration and an opening camera move. Editable entities and
WorldGen/Gemini integration are a later phase and SHALL NOT be claimed for the
slice until implemented.

## R7 Not the default
The slice SHALL live on its own page (`/photoreal.html`) and SHALL NOT replace
the studio's opening world until the user approves it.

## R8 Performance honesty
Frame time SHALL be measured, labelled software (SwiftShader) or hardware GPU.
