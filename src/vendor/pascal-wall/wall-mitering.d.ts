import type { WallNode } from './types.js';
export interface Point2D {
    x: number;
    y: number;
}
export interface WallMiterBoundaryPoints {
    endLeft: Point2D;
    endRight: Point2D;
    startLeft: Point2D;
    startRight: Point2D;
}
type WallIntersections = Map<string, {
    left?: Point2D;
    right?: Point2D;
    closing?: Point2D;
    closingPath?: Point2D[];
}>;
type JunctionData = Map<string, WallIntersections>;
declare function pointToKey(p: Point2D, tolerance?: number): string;
interface Junction {
    connectedWalls: Array<{
        wall: WallNode;
        endType: 'start' | 'end' | 'passthrough';
    }>;
    meetingPoint: Point2D;
}
export interface WallMiterData {
    junctionData: JunctionData;
    junctions: Map<string, Junction>;
}
/**
 * Calculates miter data for all walls on a level
 */
export declare function calculateLevelMiters(walls: WallNode[], facePadding?: number): WallMiterData;
export declare function getWallMiterBoundaryPoints(wall: WallNode, miterData: WallMiterData, facePadding?: number): WallMiterBoundaryPoints | null;
/**
 * Gets wall IDs that share junctions with the given walls
 */
export declare function getAdjacentWallIds(allWalls: WallNode[], dirtyWallIds: Set<string>): Set<string>;
export { pointToKey };
//# sourceMappingURL=wall-mitering.d.ts.map
