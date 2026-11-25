/** Minimal structural type for the vendored Pascal wall code (the full zod schema is not vendored). */
export interface WallNode {
  id: string;
  start: [number, number];
  end: [number, number];
  thickness?: number;
  height?: number;
  curveOffset?: number;
  [key: string]: unknown;
}
