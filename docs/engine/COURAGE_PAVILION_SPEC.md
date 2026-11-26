# Courage Pavilion: architecture specification for tomorrow's build

Status: DRAFT. Not built. Waits for the owner's hospital reference images before any visual construction.
Same engine as Adaptive Living: a `WorldSpec` (`src/engine/worlds/courageHospital.ts`, to be written) built by `buildWorld`. No hospital-only code path.

No medical effectiveness claim is made. Accessibility checks are design heuristics, not compliance.

## Room program (metres, wall centre lines, x east, z south)

| Room id | Type | Size | Notes |
|---|---|---|---|
| reception | reception | 7.0 x 5.0 | entrance on the west wall (door 1.2 m), reception counter, check-in |
| waiting | waiting | 7.0 x 5.0 | open to reception through a 3.0 m archway; seating, plants, low TV |
| play | play | 8.0 x 6.0 | soft play mat, child tables and chairs, toys, bookshelf |
| family | living | 5.0 x 4.5 | family comfort area: sofa, armchairs, coffee table, kitchenette corner |
| exam1 | exam | 4.2 x 4.5 | examination couch, desk, two chairs, hand basin, cabinet |
| exam2 | exam | 4.2 x 4.5 | same program (a second room proves the engine repeats rooms) |
| quiet | bedroom | 3.6 x 3.6 | quiet sensory retreat: independent from the corridor by a door and an inner vestibule; dim warm light; low seat, soft rug |
| corridor | corridor | 2.0 wide | joins every room; 2.0 m so two wheelchairs pass |
| toilet | bathroom | 2.4 x 2.6 | accessible WC with grab bars and wall-hung basin |

Layout: two rows around the corridor (the `fromPlan` rule for four or more rooms), entrance at the corridor's west end; the quiet retreat is placed at the far east end behind its own door so it is not a through-route.

## Assets needed

| Need | Source today | Gap |
|---|---|---|
| couches, seats, desks, cabinets, plants, rugs, toys | existing catalog (Poly Haven GLB and procedural) | none |
| examination couch | procedural `exam-bed` | check realism against the references |
| hospital bed, IV stand, monitors, scanners | none | UNSUPPORTED: the planner reports it; a verified CC0 model or a procedural recipe is needed |
| curtain track, handrails, wall guards, wayfinding signs | none | procedural recipes (wall rail, curtain, sign) |
| child-sized furniture | `child-chair`, `child-desk` | ok |
| people (child patient, mother, father, doctors, nurses) | none | Character Provider (`src/engine/characters.ts`) has no verified asset; shown as "Not shown" |

## Engine work before building

1. `exam-bed` and `reception-counter` realism pass (procedural PBR, same style as the cabinetry).
2. Wall rail and curtain recipes.
3. A `courageHospital` WorldSpec with the program above; run `validateWorld` (route and turning-space checks).
4. Sensory retreat lighting preset (warm, low) using the existing room-light tag `lt:1`.

## Owner input needed

Hospital reference images (colour, materials, signage, lighting mood).
