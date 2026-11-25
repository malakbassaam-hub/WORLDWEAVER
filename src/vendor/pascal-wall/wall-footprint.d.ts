import type { WallNode } from './types.js';
import { type Point2D, type WallMiterData } from './wall-mitering.js';
export { faceOnLine, justificationForFaceOnLine } from './wall-frame.js';
export { calculateLevelMiters, type Point2D, type WallMiterData } from './wall-mitering.js';
export declare const DEFAULT_WALL_THICKNESS = 0.1;
export declare const DEFAULT_WALL_HEIGHT = 2.5;
export declare const CURVED_WALL_SURFACE_SEGMENTS = 24;
export declare function getWallThickness(wallNode: WallNode): number;
export declare function getWallPlanFootprint(wallNode: WallNode, miterData: WallMiterData): Point2D[];
/**
 * The points that close a wall end at a junction in `getWallPlanFootprint`'s polygon: one point,
 * or several where a T-junction's closing path goes around the joint. Readers that index into the
 * polygon (front/back edges) must count these rather than assume one.
 */
export declare function getWallJunctionClosing(junction: {
    closing?: Point2D;
    closingPath?: Point2D[];
}, end: Point2D): Point2D[];
//# sourceMappingURL=wall-footprint.d.ts.map
