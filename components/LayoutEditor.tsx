"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AreaShape, PlanSvg, TableShape } from "@/components/FloorPlan";
import type { Area, AreaKind, Floor } from "@/lib/cafes";
import { BOUNDS, clampRect, contains, findSpot, overlaps, tableRect, type Rect, type Rot } from "@/lib/layout";
import { TABLE_SIZES } from "@/lib/occupancy";

type EditArea = Omit<Area, "id"> & { id: number | null; key: string };
type EditTable = { id: number | null; key: string; label: number | null; area: string; size: number; x: number; y: number; rot: Rot };
type EditFloor = { id: number | null; key: string; name: string; areas: EditArea[]; tables: EditTable[] };
type Selection = { kind: "area" | "table"; key: string } | null;
type Drag = {
  kind: "move-area" | "resize-area" | "move-table";
  key: string;
  start: { x: number; y: number };
  floorBefore: EditFloor;
};

let counter = 0;
const newKey = () => `n${++counter}`;

function fromFloors(floors: Floor[]): EditFloor[] {
  return floors.map((f) => ({
    id: f.id,
    key: `f${f.id}`,
    name: f.name,
    areas: f.areas.map((a) => ({ ...a, key: `a${a.id}` })),
    tables: f.tables.map((t) => ({ id: t.id, key: `t${t.id}`, label: t.label, area: `a${t.areaId}`, size: t.size, x: t.x, y: t.y, rot: t.rot })),
  }));
}

const toPayload = (floors: EditFloor[]) => ({
  floors: floors.map((f) => ({
    id: f.id,
    name: f.name,
    areas: f.areas.map(({ id, key, name, kind, setting, smoking, x, y, w, h }) => ({ id, key, name, kind, setting, smoking, x, y, w, h })),
    tables: f.tables.map(({ id, area, size, x, y, rot }) => ({ id, area, size, x, y, rot })),
  })),
});

// The seating area holding the whole table, or null when it sits across or outside areas.
function areaFor(floor: EditFloor, rect: Rect): EditArea | null {
  return floor.areas.find((a) => a.kind === "seating" && contains(a, rect)) ?? null;
}

function tableFits(floor: EditFloor, table: EditTable): boolean {
  const rect = tableRect(table);
  return !!areaFor(floor, rect) && floor.tables.every((t) => t.key === table.key || !overlaps(rect, tableRect(t)));
}

// Every table inside a seating area and clear of the others: the same rule the server checks.
function floorValid(floor: EditFloor): boolean {
  return floor.tables.every((t) => {
    const area = floor.areas.find((a) => a.key === t.area);
    return area?.kind === "seating" && contains(area, tableRect(t)) && tableFits(floor, t);
  });
}

export function LayoutEditor({ cafeId, initialFloors }: { cafeId: number; initialFloors: Floor[] }) {
  const [floors, setFloors] = useState(() => fromFloors(initialFloors));
  const [current, setCurrent] = useState(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const drag = useRef<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const floor = floors[current] as EditFloor | undefined;
  const selectedArea = selection?.kind === "area" ? floor?.areas.find((a) => a.key === selection.key) : undefined;
  const selectedTable = selection?.kind === "table" ? floor?.tables.find((t) => t.key === selection.key) : undefined;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function updateFloor(change: (f: EditFloor) => EditFloor) {
    setFloors((all) => all.map((f, i) => (i === current ? change(f) : f)));
    setDirty(true);
    setMessage("");
  }

  // Pointer position in grid cells.
  function cellPoint(event: ReactPointerEvent): { x: number; y: number } {
    const matrix = svg.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return { x: p.x, y: p.y };
  }

  function startDrag(event: ReactPointerEvent, kind: Drag["kind"], key: string) {
    if (!floor) return;
    event.stopPropagation();
    svg.current!.setPointerCapture(event.pointerId);
    drag.current = { kind, key, start: cellPoint(event), floorBefore: floor };
    setSelection({ kind: kind === "move-table" ? "table" : "area", key });
  }

  function onPointerMove(event: ReactPointerEvent) {
    const d = drag.current;
    if (!d) return;
    const p = cellPoint(event);
    const dx = Math.round(p.x - d.start.x);
    const dy = Math.round(p.y - d.start.y);
    const before = d.floorBefore;
    if (d.kind === "move-table") {
      const t = before.tables.find((t) => t.key === d.key)!;
      const moved = clampRect({ ...tableRect(t), x: t.x + dx, y: t.y + dy });
      setFloors((all) => all.map((f, i) => (i === current ? { ...before, tables: before.tables.map((u) => (u.key === d.key ? { ...u, x: moved.x, y: moved.y } : u)) } : f)));
    } else if (d.kind === "move-area") {
      const a = before.areas.find((a) => a.key === d.key)!;
      const moved = clampRect({ ...a, x: a.x + dx, y: a.y + dy });
      const ox = moved.x - a.x;
      const oy = moved.y - a.y;
      // An area carries its tables with it.
      setFloors((all) =>
        all.map((f, i) =>
          i === current
            ? {
                ...before,
                areas: before.areas.map((u) => (u.key === d.key ? { ...u, x: moved.x, y: moved.y } : u)),
                tables: before.tables.map((t) => (t.area === d.key ? { ...t, x: t.x + ox, y: t.y + oy } : t)),
              }
            : f,
        ),
      );
    } else {
      const a = before.areas.find((a) => a.key === d.key)!;
      const w = Math.min(Math.max(2, a.w + dx), BOUNDS.w - a.x);
      const h = Math.min(Math.max(2, a.h + dy), BOUNDS.h - a.y);
      setFloors((all) => all.map((f, i) => (i === current ? { ...before, areas: before.areas.map((u) => (u.key === d.key ? { ...u, w, h } : u)) } : f)));
    }
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d || !floor) return;
    let next = floor;
    if (d.kind === "move-table") {
      // A dropped table joins whichever seating area now holds it.
      const t = floor.tables.find((t) => t.key === d.key)!;
      const area = areaFor(floor, tableRect(t));
      if (area) next = { ...floor, tables: floor.tables.map((u) => (u.key === d.key ? { ...u, area: area.key } : u)) };
    }
    if (next === d.floorBefore) return;
    if (!floorValid(next)) {
      setFloors((all) => all.map((f, i) => (i === current ? d.floorBefore : f)));
      setMessage(d.kind === "move-table" ? "Meja harus di dalam area duduk dan tidak bertumpuk." : "Area harus tetap memuat semua mejanya.");
      return;
    }
    setFloors((all) => all.map((f, i) => (i === current ? next : f)));
    setDirty(true);
    setMessage("");
  }

  function addFloor() {
    const name = `Lantai ${floors.length + 1}`;
    setFloors((all) => [...all, { id: null, key: newKey(), name, areas: [], tables: [] }]);
    setCurrent(floors.length);
    setSelection(null);
    setDirty(true);
  }

  function removeFloor() {
    if (!floor || !confirm(`Hapus ${floor.name} beserta semua area dan mejanya?`)) return;
    setFloors((all) => all.filter((_, i) => i !== current));
    setCurrent(Math.max(0, current - 1));
    setSelection(null);
    setDirty(true);
  }

  function moveFloor(by: -1 | 1) {
    const target = current + by;
    if (target < 0 || target >= floors.length) return;
    setFloors((all) => {
      const next = [...all];
      [next[current], next[target]] = [next[target], next[current]];
      return next;
    });
    setCurrent(target);
    setDirty(true);
  }

  function addArea(kind: AreaKind) {
    if (!floor) return;
    const spot = findSpot(8, 6, floor.areas, BOUNDS, 0);
    if (!spot) return setMessage("Denah penuh. Kecilkan area lain dulu.");
    const area: EditArea = {
      id: null,
      key: newKey(),
      name: kind === "parking" ? "Parkir" : "Area baru",
      kind,
      setting: kind === "parking" ? "outdoor" : "indoor",
      smoking: false,
      ...spot,
    };
    updateFloor((f) => ({ ...f, areas: [...f.areas, area] }));
    setSelection({ kind: "area", key: area.key });
  }

  function addTable(size: number) {
    if (!floor) return;
    const area = selectedArea?.kind === "seating" ? selectedArea : floor.areas.find((a) => a.kind === "seating");
    if (!area) return setMessage("Tambahkan area duduk dulu.");
    const footprint = tableRect({ x: 0, y: 0, size, rot: 0 });
    // The top two rows of an area hold its name and tags.
    const below = { ...area, y: area.y + 2, h: area.h - 2 };
    const spot = findSpot(footprint.w, footprint.h, floor.tables.map(tableRect), below, 0);
    if (!spot) return setMessage(`${area.name} penuh. Perbesar areanya dulu.`);
    const table: EditTable = { id: null, key: newKey(), label: null, area: area.key, size, x: spot.x, y: spot.y, rot: 0 };
    updateFloor((f) => ({ ...f, tables: [...f.tables, table] }));
    setSelection({ kind: "table", key: table.key });
  }

  function changeTable(patch: Partial<EditTable>) {
    if (!floor || !selectedTable) return;
    const changed = { ...selectedTable, ...patch };
    const next = { ...floor, tables: floor.tables.map((t) => (t.key === changed.key ? changed : t)) };
    if (!floorValid(next)) return setMessage("Tidak muat di sini. Geser mejanya dulu.");
    updateFloor(() => next);
  }

  function changeArea(patch: Partial<EditArea>) {
    if (!selectedArea) return;
    updateFloor((f) => ({ ...f, areas: f.areas.map((a) => (a.key === selectedArea.key ? { ...a, ...patch } : a)) }));
  }

  function removeSelected() {
    if (!selection) return;
    if (selection.kind === "table") {
      updateFloor((f) => ({ ...f, tables: f.tables.filter((t) => t.key !== selection.key) }));
    } else {
      const count = floor?.tables.filter((t) => t.area === selection.key).length ?? 0;
      if (count && !confirm(`Area ini berisi ${count} meja. Hapus semuanya?`)) return;
      updateFloor((f) => ({
        ...f,
        areas: f.areas.filter((a) => a.key !== selection.key),
        tables: f.tables.filter((t) => t.area !== selection.key),
      }));
    }
    setSelection(null);
  }

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/cafes/${cafeId}/layout`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(toPayload(floors)),
      });
      const data = (await response.json().catch(() => ({}))) as { floors?: Floor[]; error?: string };
      if (!response.ok || !data.floors) {
        setMessage(data.error ?? "Gagal menyimpan. Coba lagi.");
      } else {
        setFloors(fromFloors(data.floors));
        setSelection(null);
        setDirty(false);
        setMessage("Denah tersimpan.");
      }
    } catch {
      setMessage("Tidak bisa terhubung ke where2go. Periksa koneksi lalu coba lagi.");
    }
    setBusy(false);
  }

  return (
    <div className="layout-editor">
      <div className="editor-floors nav-pill-group" role="group" aria-label="Lantai">
        {floors.map((f, i) => (
          <button
            key={f.key}
            className="category-tab"
            aria-pressed={i === current}
            onClick={() => {
              setCurrent(i);
              setSelection(null);
            }}
          >
            {f.name}
          </button>
        ))}
        <button className="category-tab" onClick={addFloor}>
          + Lantai
        </button>
      </div>

      {floor ? (
        <>
          <div className="editor-row">
            <input
              className="text-input"
              aria-label="Nama lantai"
              value={floor.name}
              maxLength={40}
              onChange={(e) => updateFloor((f) => ({ ...f, name: e.target.value }))}
            />
            <button className="button button-secondary" onClick={() => moveFloor(-1)} disabled={current === 0} aria-label="Geser lantai ke kiri">
              ←
            </button>
            <button className="button button-secondary" onClick={() => moveFloor(1)} disabled={current === floors.length - 1} aria-label="Geser lantai ke kanan">
              →
            </button>
            <button className="button button-secondary" onClick={removeFloor}>
              Hapus lantai
            </button>
          </div>

          <div className="editor-row editor-tools">
            <button className="button button-secondary" onClick={() => addArea("seating")}>
              + Area duduk
            </button>
            <button className="button button-secondary" onClick={() => addArea("parking")}>
              + Parkir
            </button>
            {TABLE_SIZES.map((size) => (
              <button key={size} className="button button-secondary" onClick={() => addTable(size)}>
                + Meja {size}
              </button>
            ))}
          </div>

          <PlanSvg
            label={`Editor denah ${floor.name}`}
            ref={svg}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerDown={() => setSelection(null)}
            data-editing
          >
            {floor.areas.map((area) => (
              <g key={area.key} onPointerDown={(e) => startDrag(e, "move-area", area.key)}>
                <AreaShape area={{ ...area, id: 0 }} selected={selection?.key === area.key} />
                {selection?.key === area.key && (
                  <rect
                    className="plan-handle"
                    x={area.x + area.w - 1}
                    y={area.y + area.h - 1}
                    width={1}
                    height={1}
                    onPointerDown={(e) => startDrag(e, "resize-area", area.key)}
                  />
                )}
              </g>
            ))}
            {floor.tables.map((table) => (
              <g key={table.key} onPointerDown={(e) => startDrag(e, "move-table", table.key)}>
                <TableShape table={table} label={table.label ?? "+"} selected={selection?.key === table.key} />
              </g>
            ))}
          </PlanSvg>

          {selectedArea && (
            <div className="editor-panel">
              <div className="editor-row">
                <input
                  className="text-input"
                  aria-label="Nama area"
                  value={selectedArea.name}
                  maxLength={40}
                  onChange={(e) => changeArea({ name: e.target.value })}
                />
              </div>
              <div className="editor-row">
                <div className="nav-pill-group" role="group" aria-label="Indoor atau outdoor">
                  <button className="category-tab" aria-pressed={selectedArea.setting === "indoor"} onClick={() => changeArea({ setting: "indoor" })}>
                    Dalam
                  </button>
                  <button className="category-tab" aria-pressed={selectedArea.setting === "outdoor"} onClick={() => changeArea({ setting: "outdoor" })}>
                    Luar
                  </button>
                </div>
                {selectedArea.kind === "seating" && (
                  <div className="nav-pill-group" role="group" aria-label="Merokok">
                    <button className="category-tab" aria-pressed={!selectedArea.smoking} onClick={() => changeArea({ smoking: false })}>
                      Bebas rokok
                    </button>
                    <button className="category-tab" aria-pressed={selectedArea.smoking} onClick={() => changeArea({ smoking: true })}>
                      Merokok
                    </button>
                  </div>
                )}
              </div>
              <p className="field-hint">Seret area untuk memindahkan, seret kotak di pojok kanan bawah untuk mengubah ukuran.</p>
              <button className="button button-secondary" onClick={removeSelected}>
                Hapus area
              </button>
            </div>
          )}

          {selectedTable && (
            <div className="editor-panel">
              <div className="editor-row">
                <div className="nav-pill-group" role="group" aria-label="Jumlah kursi">
                  {TABLE_SIZES.map((size) => (
                    <button key={size} className="category-tab" aria-pressed={selectedTable.size === size} onClick={() => changeTable({ size })}>
                      {size} kursi
                    </button>
                  ))}
                </div>
              </div>
              <div className="editor-row">
                <button className="button button-secondary" onClick={() => changeTable({ rot: selectedTable.rot === 0 ? 90 : 0 })}>
                  Putar 90°
                </button>
                <button className="button button-secondary" onClick={removeSelected}>
                  Hapus meja
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="notice">Belum ada lantai. Tambahkan lantai untuk mulai menggambar denah.</p>
      )}

      <div className="field">
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
        <button className="button button-primary" onClick={save} disabled={busy || !dirty}>
          {busy ? "Menyimpan…" : dirty ? "Simpan denah" : "Tersimpan"}
        </button>
      </div>
    </div>
  );
}
