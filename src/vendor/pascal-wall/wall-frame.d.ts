import type { SceneNodes } from '../../lib/structure-kernel.js';
import type { WallNode } from '../../schema/nodes/wall.js';
import type { Point2D } from './wall-mitering.js';
export type WallJustification = 'a' | 'b';
export type WallFaceOffsets = {
    a: number;
    b: number;
};
type WallFrame = Pick<WallNode, 'thickness' | 'justification'>;
type WallLine = WallFrame & Pick<WallNode, 'start' | 'end'>;
export declare function getWallFaceOffsets(wall: WallFrame): WallFaceOffsets;
export declare function getWallBodyCenterOffset(wall: WallFrame): number;
export declare function getWallBodyLine(wall: WallLine): {
    start: Point2D;
    end: Point2D;
};
export declare function getWallFaceLine(wall: WallLine, face: WallJustification): {
    start: Point2D;
    end: Point2D;
};
export declare function getWallLocalFaceZ(wall: WallFrame, face: WallJustification): number;
/**
 * Which physical face a point on the wall mesh lies on, from wall-local
 * coordinates (x along the chord, z toward its left) — never from the material
 * a face happens to draw with. Curved walls use the arc's own frame, so a point
 * near an arc end is judged against the curve, not the chord. Returns null for
 * caps and tops (the surface normal is not across the wall) and for points too
 * close to the body centre to call.
 */
export declare function getWallFaceAtLocalPoint(wall: WallLine & Pick<WallNode, 'curveOffset'>, localPosition: readonly [number, number, number], localNormal?: readonly [number, number, number]): WallJustification | null;
export declare function faceOnLine(wall: Pick<WallNode, 'justification'>): 'a' | 'b' | 'center';
export declare function justificationForFaceOnLine(face: 'a' | 'b' | 'center'): WallJustification | undefined;
export declare function buildWallJustificationPatch(justification: WallJustification | undefined): Pick<WallNode, 'justification'>;
/**
 * Turns a wall around. Face `a` becomes `b`, so everything keyed by face swaps
 * with it, and region stations are re-measured from the new start. Zone
 * `wallOverrides` live on zones; callers reversing a wall swap those too.
 */
export declare function reverseWallDirection(wall: WallNode): Partial<WallNode>;
export declare function planWallJustification(nodes: SceneNodes, wallId: string, justification: WallJustification | undefined): Array<{
    id: WallNode['id'];
    data: Pick<WallNode, 'justification'>;
}>;
export {};
//# sourceMappingURL=wall-frame.d.ts.map
