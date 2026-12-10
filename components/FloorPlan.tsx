import type { ReactNode } from "react";
import type { Area } from "@/lib/cafes";
import { BOUNDS, tableRect, type PlacedTable, type Rect } from "@/lib/layout";

// Drawn in grid cells: the SVG's viewBox is the grid, so 1 unit = 1 cell.

export function areaTags(area: Pick<Area, "kind" | "setting" | "smoking">): string {
  if (area.kind === "parking") return "Parkir";
  return [area.setting === "outdoor" ? "Luar" : "Dalam", area.smoking ? "Merokok" : "Bebas rokok"].join(" · ");
}

export function AreaShape({ area, selected, children }: { area: Area; selected?: boolean; children?: ReactNode }) {
  return (
    <g className="plan-area" data-kind={area.kind} data-setting={area.setting} data-selected={selected || undefined}>
      <rect x={area.x} y={area.y} width={area.w} height={area.h} rx={0.3} />
      <text x={area.x + 0.4} y={area.y + 0.9} className="plan-area-name">
        {area.name}
      </text>
      <text x={area.x + 0.4} y={area.y + 1.7} className="plan-area-tags">
        {areaTags(area)}
      </text>
      {children}
    </g>
  );
}

// Chairs sit along the two long sides, like TableIcon; the table body fills the middle row.
export function TableShape({
  table,
  label,
  free,
  selected,
}: {
  table: PlacedTable;
  label: number | string;
  free?: boolean;
  selected?: boolean;
}) {
  const r = tableRect(table);
  const vertical = table.rot === 90;
  const perSide = table.size / 2;
  const long = vertical ? r.h : r.w;
  const chairs = Array.from({ length: perSide }, (_, i) => 0.2 + ((long - 0.4) / perSide) * (i + 0.5));
  const body = vertical
    ? { x: r.x + 1, y: r.y + 0.2, width: 1, height: r.h - 0.4 }
    : { x: r.x + 0.2, y: r.y + 1, width: r.w - 0.4, height: 1 };
  return (
    <g className="plan-table" data-free={free === undefined ? undefined : free} data-selected={selected || undefined}>
      <rect x={r.x} y={r.y} width={r.w} height={r.h} className="plan-table-hit" />
      {chairs.flatMap((c) =>
        vertical
          ? [<circle key={`a${c}`} cx={r.x + 0.5} cy={r.y + c} r={0.3} />, <circle key={`b${c}`} cx={r.x + 2.5} cy={r.y + c} r={0.3} />]
          : [<circle key={`a${c}`} cx={r.x + c} cy={r.y + 0.5} r={0.3} />, <circle key={`b${c}`} cx={r.x + c} cy={r.y + 2.5} r={0.3} />],
      )}
      <rect {...body} rx={0.2} className="plan-table-body" />
      <text x={body.x + body.width / 2} y={body.y + body.height / 2} className="plan-table-label">
        {label}
      </text>
    </g>
  );
}

export function PlanSvg({
  children,
  label,
  box = BOUNDS,
  ...rest
}: { children: ReactNode; label: string; box?: Rect } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg className="plan" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={label} {...rest}>
      <rect className="plan-floor" x={box.x} y={box.y} width={box.w} height={box.h} />
      {children}
    </svg>
  );
}

type PlanFloor = {
  name: string;
  areas: Area[];
  tables: (PlacedTable & { id: number; label: number; free: boolean })[];
};

// Read-only plan for the cafe page. Free/taken is drawn only while the count is live.
// Cropped to the drawn areas plus one cell, so a small cafe is not lost in empty grid.
export function FloorPlan({ floor, live }: { floor: PlanFloor; live: boolean }) {
  const x = Math.min(...floor.areas.map((a) => a.x)) - 1;
  const y = Math.min(...floor.areas.map((a) => a.y)) - 1;
  const box = floor.areas.length
    ? { x, y, w: Math.max(...floor.areas.map((a) => a.x + a.w)) + 1 - x, h: Math.max(...floor.areas.map((a) => a.y + a.h)) + 1 - y }
    : BOUNDS;
  return (
    <PlanSvg label={`Denah ${floor.name}`} box={box}>
      {floor.areas.map((area) => (
        <AreaShape key={area.id} area={area} />
      ))}
      {floor.tables.map((table) => (
        <TableShape key={table.id} table={table} label={table.label} free={live ? table.free : undefined} />
      ))}
    </PlanSvg>
  );
}
