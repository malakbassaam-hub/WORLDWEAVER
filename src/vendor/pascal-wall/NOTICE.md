Vendored from @pascal-app/core 1.1.6 (https://github.com/pascalorg/editor), MIT License,
Copyright (c) 2026 Pascal Group Inc.

Files: wall-footprint, wall-mitering, wall-frame, wall-curve (systems/wall/*).
Changes: removed the `roomSideFaces` re-export (needs the room graph and React-side stores);
the `WallNode` import now points at a minimal local type (types.d.ts).
Why vendored: the npm package has React, react-three-fiber and drei as peer dependencies
and is 16 MB; these four files are dependency free and give mitred wall footprints and
T-junction closing geometry, which is the part of the architecture we reuse.

MIT License text: https://github.com/pascalorg/editor/blob/main/LICENSE
(Permission is granted to use, copy, modify, merge, publish, distribute and sublicense, provided
this copyright and permission notice is included in all copies or substantial portions.)
