# Genuine Kiro usage — WORLDWEAVER

Audited December 3, 2026 against local Git history and preserved repository files.
This records historical Kiro contributions. The final rescue, capability repair,
production packaging and current acceptance tests were performed with Codex.

## Verified historical contributions

- **Kiro development configuration and steering:** commit `1e03dff6b7da8a58b5fcbd1ce8a1cfb86a888430`
  (November 17) adds `.kiro/agents/worldweaver-dev.md`, `.kiro/steering/product.md`,
  `tech.md`, `status.md` and the structured-output preflight script. The configuration
  establishes scope, server-only secrets, strict model validation and honest status.
- **World Morph domain implementation:** merge `8db8771ea582adaa1341960c2274c1732926a286`
  (November 19) explicitly credits "Kiro's completed World Morph domain logic".
  Its commit body identifies `src/core/presentation.ts`, `pose.ts`, `ledger.ts`,
  `futures.ts`, `src/director/morph.ts`, controller/apply/translation support,
  characters and server-side morph handlers, with domain tests. The merge
  distinguishes this work from Kilo-owned rendering/UI files. These original
  modules remain preserved; that history does not mean every legacy feature is
  connected to the current settlement studio.
- **Specification workflow:** `.kiro/specs/photoreal-alpine-village/requirements.md`,
  `design.md`, `tasks.md` preserve the actual Alpine specification, asset/visual
  constraints and task history. Unchecked historical tasks remain unchecked;
  they have not been retroactively marked complete to improve the submission.
- **Historical evidence pack:** commit `9c4d0431cc5406d6ddcd69411572ffa92564480c`
  (November 26), `docs/submission/KIRO_EVIDENCE_PACK.md`, records the existing
  specification/steering workflow and documented defect investigations. Its
  broader narrative is a historical project report; do not infer that Kiro wrote
  all later work or every file described there.

## Evidence for the submission video

The owner has genuine Kiro screenshots. Use those original screenshots to show
actual Kiro sessions alongside the matching specs, steering and historical commit
above. Screenshots were not supplied to this repair session and have not been
invented, altered or claimed as visually audited here. Do not manufacture a new
Kiro session or relabel Codex output as Kiro work.

Reproduce the repository audit:

```sh
git show --format=fuller --stat 1e03dff
git show --format=fuller --stat 8db8771
git show --format=fuller --stat 9c4d043
git log --oneline --all -- .kiro
git ls-files .kiro
```

Code/configuration and explicit commit attribution are verified. Provider-call
counts, productivity percentages, unseen chat transcripts and ownership of every
line are not claimed. Preserve `.kiro/` and this file in the public source when
publication is authorized.
