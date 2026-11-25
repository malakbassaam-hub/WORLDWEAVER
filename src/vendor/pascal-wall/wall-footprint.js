import { getWallSurfacePolygon, isCurvedWall } from './wall-curve.js';
import { getWallFaceOffsets } from './wall-frame.js';
import { getWallMiterBoundaryPoints, pointToKey, } from './wall-mitering.js';
export { faceOnLine, justificationForFaceOnLine } from './wall-frame.js';
export { calculateLevelMiters } from './wall-mitering.js';
export const DEFAULT_WALL_THICKNESS = 0.1;
export const DEFAULT_WALL_HEIGHT = 2.5;
export const CURVED_WALL_SURFACE_SEGMENTS = 24;
export function getWallThickness(wallNode) {
    return wallNode.thickness ?? DEFAULT_WALL_THICKNESS;
}
export function getWallPlanFootprint(wallNode, miterData) {
    const { junctionData } = miterData;
    const wallStart = { x: wallNode.start[0], y: wallNode.start[1] };
    const wallEnd = { x: wallNode.end[0], y: wallNode.end[1] };
    const { a, b } = getWallFaceOffsets(wallNode);
    const v = { x: wallEnd.x - wallStart.x, y: wallEnd.y - wallStart.y };
    const L = Math.sqrt(v.x * v.x + v.y * v.y);
    if (L < 1e-9) {
        return [];
    }
    const nUnit = { x: -v.y / L, y: v.x / L };
    const keyStart = pointToKey(wallStart);
    const keyEnd = pointToKey(wallEnd);
    const startJunction = junctionData.get(keyStart)?.get(wallNode.id);
    const endJunction = junctionData.get(keyEnd)?.get(wallNode.id);
    if (isCurvedWall(wallNode)) {
        const boundaryPoints = getWallMiterBoundaryPoints(wallNode, miterData);
        if (!boundaryPoints) {
            return [];
        }
        const { startLeft, startRight, endLeft, endRight } = boundaryPoints;
        return getWallSurfacePolygon(wallNode, CURVED_WALL_SURFACE_SEGMENTS, {
            endLeft,
            endRight,
            startLeft,
            startRight,
        });
    }
    const pStartLeft = startJunction?.left || {
        x: wallStart.x + nUnit.x * a,
        y: wallStart.y + nUnit.y * a,
    };
    const pStartRight = startJunction?.right || {
        x: wallStart.x - nUnit.x * -b,
        y: wallStart.y - nUnit.y * -b,
    };
    const pEndLeft = endJunction?.right || {
        x: wallEnd.x + nUnit.x * a,
        y: wallEnd.y + nUnit.y * a,
    };
    const pEndRight = endJunction?.left || {
        x: wallEnd.x - nUnit.x * -b,
        y: wallEnd.y - nUnit.y * -b,
    };
    const polygon = [pStartRight, pEndRight];
    if (endJunction)
        polygon.push(...getWallJunctionClosing(endJunction, wallEnd));
    polygon.push(pEndLeft, pStartLeft);
    if (startJunction)
        polygon.push(...getWallJunctionClosing(startJunction, wallStart));
    return polygon;
}
/**
 * The points that close a wall end at a junction in `getWallPlanFootprint`'s polygon: one point,
 * or several where a T-junction's closing path goes around the joint. Readers that index into the
 * polygon (front/back edges) must count these rather than assume one.
 */
export function getWallJunctionClosing(junction, end) {
    return junction.closingPath ?? [junction.closing ?? end];
}
