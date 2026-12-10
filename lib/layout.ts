// Floor plans are drawn on a grid of cells. Pure geometry shared by the editor, the read-only
// plan, the layout API's validation, and the seed.

export const GRID = { cols: 30, rows: 20 };
export const BOUNDS: Rect = { x: 0, y: 0, w: GRID.cols, h: GRID.rows };

export type Rect = { x: number; y: number; w: number; h: number };
export type Rot = 0 | 90;
export type PlacedTable = { x: number; y: number; size: number; rot: Rot };

// Footprint includes the chairs: a row of chairs, the table, a row of chairs.
// Width grows with seats per side; a 2-seat table is 2 cells wide so its chairs have room.
export function tableRect(t: PlacedTable): Rect {
  const w = Math.max(2, t.size / 2 + 1);
  const h = 3;
  return t.rot === 90 ? { x: t.x, y: t.y, w: h, h: w } : { x: t.x, y: t.y, w, h };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h
  );
}

// Snaps to whole cells and keeps the rect inside the bounds (moving it, never shrinking it).
export function clampRect(r: Rect, bounds: Rect = BOUNDS): Rect {
  const x = Math.min(Math.max(Math.round(r.x), bounds.x), bounds.x + bounds.w - r.w);
  const y = Math.min(Math.max(Math.round(r.y), bounds.y), bounds.y + bounds.h - r.h);
  return { ...r, x, y };
}

// First top-left spot, row by row, where a w×h rect fits inside bounds with `gap` cells clear
// of every taken rect. Null when the bounds are full.
export function findSpot(w: number, h: number, taken: Rect[], bounds: Rect = BOUNDS, gap = 1): Rect | null {
  for (let y = bounds.y; y + h <= bounds.y + bounds.h; y++) {
    for (let x = bounds.x; x + w <= bounds.x + bounds.w; x++) {
      const padded = { x: x - gap, y: y - gap, w: w + 2 * gap, h: h + 2 * gap };
      if (!taken.some((t) => overlaps(padded, t))) return { x, y, w, h };
    }
  }
  return null;
}
