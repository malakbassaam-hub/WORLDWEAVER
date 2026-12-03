# Release status — December 3, 2026

Application checkpoint: d1b96a0, accepted by owner. Development is closed.
Release publication is a separate license-clean branch, release/competition-2026.
The original final/integrated-studio branch and checkpoints remain preserved.

| Gate | Current state |
| --- | --- |
| Existing integrated/local live workflows | PASS — existing evidence accepted; no full suite rerun |
| Correct account/repository | PASS — malakbassaam-hub/WORLDWEAVER, authenticated owner/admin |
| Unverified legacy models | Excluded from publication history and runtime package |
| Secret scan of exact publication history | PASS ? zero findings; exact final history scanned, see evidence/final-history-scan.json |
| Public release branch | PASS ? f5f3142 published without force; see evidence/github-publication.json |
| Free Node24 deployment | Owner Render account/GitHub access connected; service deployment pending |
| Clean Git export / selected-asset routes | PASS ? clean-export-build.json and clean-server-routes.json |
| Runtime dependency audit | PASS ? zero known production vulnerabilities |
| Public judge browser acceptance | UNVERIFIED until real HTTPS deployment |
| Kiro artifacts/history | Preserved; audited Kiro commits retain original IDs |
| Final owner video/Devpost submission | Owner action; not performed by the agent |

Public source target:
https://github.com/malakbassaam-hub/WORLDWEAVER/tree/release/competition-2026

There is no verified public application URL yet. Do not submit a guessed URL.

## Deployment

Render configuration selects only Free compute, Node24.22.1, same-origin Node
frontend/API, HOST0.0.0.0 and the platform PORT. Build installs dev dependencies
explicitly, then runs build:product. Start executes dist-product/server.mjs.
GEMINI_API_KEY must be entered through Render's secret UI by the owner, never chat.
Auto-deploy is off so release changes do not trigger unexpected redeploys.

The free host can sleep after15 idle minutes; the first request may take about a
minute to wake. Browser-local gallery survives server restarts; the server needs
no persistent disk or database. Judge access must remain available until the end
of the official judging period. Keep the provider account/quota active.

References: https://render.com/docs/free and https://render.com/docs/node-version

The first367MiBsource-history upload timed out before branch creation. The publication
copy additionally omits redundant engineering binary renders/caches and a generated
GLB test export. Final product evidence, source history, Kiro artifacts and every
runtime asset remain included; full originals remain on the local source branch.
