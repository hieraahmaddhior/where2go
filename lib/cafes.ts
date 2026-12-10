import { db, type Row, type Statement } from "./db.ts";
import type { Rot } from "./layout.ts";
import type { Cafe, CafeTable } from "./occupancy.ts";

export type MerchantCafe = Cafe & { tables: CafeTable[] };
export type MenuItem = { name: string; price: number | null; note: string };
export type AreaKind = "seating" | "parking";
export type AreaSetting = "indoor" | "outdoor";
export type Area = {
  id: number;
  name: string;
  kind: AreaKind;
  setting: AreaSetting;
  smoking: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type PlanTable = { id: number; label: number; areaId: number; size: number; free: boolean; x: number; y: number; rot: Rot };
export type Floor = { id: number; name: string; areas: Area[]; tables: PlanTable[] };
export type Photo = { id: number; areaId: number | null; key: string; width: number; height: number };
export type CafeDetail = MerchantCafe & {
  demo: boolean;
  address: string;
  landmark: string;
  priceFrom: number;
  priceTo: number;
  menu: MenuItem[];
  facilities: string[];
  rules: string[];
  floors: Floor[];
  photos: Photo[];
};

// The cafe code is the merchant's credential, so it is never selected into a Cafe.
const CAFE_COLUMNS = "id, name, area, lat, lng, opens_min, closes_min, confirmed_at, heartbeat";
const DETAIL_COLUMNS = `${CAFE_COLUMNS}, demo, address, landmark, price_from, price_to, menu, facilities, rules`;
// A table's zone is its area, prefixed by the floor when the two names differ ("Lantai 2 · Teras").
const TABLES_SQL = `SELECT t.id, t.cafe_id, t.label, t.size, t.free,
    CASE WHEN f.name = a.name THEN a.name ELSE f.name || ' · ' || a.name END AS zone
  FROM cafe_tables t JOIN areas a ON a.id = t.area_id JOIN floors f ON f.id = a.floor_id`;
const TABLES_ORDER = "ORDER BY f.position, t.label";

function toCafe(row: Row, tables: CafeTable[]): MerchantCafe {
  return {
    id: Number(row.id),
    name: String(row.name),
    area: String(row.area),
    lat: Number(row.lat),
    lng: Number(row.lng),
    opensMin: Number(row.opens_min),
    closesMin: Number(row.closes_min),
    confirmedAt: Number(row.confirmed_at),
    heartbeat: Number(row.heartbeat) === 1,
    totalSeats: tables.reduce((sum, t) => sum + t.size, 0),
    totalTables: tables.length,
    freeSizes: tables.filter((t) => t.free).map((t) => t.size),
    tables,
  };
}

function toTable(row: Row): CafeTable {
  return {
    id: Number(row.id),
    label: Number(row.label),
    zone: String(row.zone),
    size: Number(row.size),
    free: Number(row.free) === 1,
  };
}

export function normalizeCode(code: unknown): string {
  return typeof code === "string" ? code.trim().toUpperCase() : "";
}

export async function listCafes(): Promise<Cafe[]> {
  const [cafes, tables] = await db().batch([`SELECT ${CAFE_COLUMNS} FROM cafes`, `${TABLES_SQL} ${TABLES_ORDER}`]);
  const byCafe = new Map<number, CafeTable[]>();
  for (const row of tables.rows) {
    const list = byCafe.get(Number(row.cafe_id)) ?? [];
    list.push(toTable(row));
    byCafe.set(Number(row.cafe_id), list);
  }
  // Per-table detail is fetched per cafe; the board only needs free sizes.
  return cafes.rows.map((row) => {
    const { tables: _tables, ...cafe } = toCafe(row, byCafe.get(Number(row.id)) ?? []);
    return cafe;
  });
}

async function tablesOf(cafeId: unknown): Promise<CafeTable[]> {
  const result = await db().execute({ sql: `${TABLES_SQL} WHERE t.cafe_id = ? ${TABLES_ORDER}`, args: [Number(cafeId)] });
  return result.rows.map(toTable);
}

export async function getFloors(cafeId: number): Promise<Floor[]> {
  const [floors, areas, tables] = await db().batch([
    { sql: "SELECT id, name FROM floors WHERE cafe_id = ? ORDER BY position", args: [cafeId] },
    {
      sql: `SELECT a.* FROM areas a JOIN floors f ON f.id = a.floor_id WHERE f.cafe_id = ? ORDER BY a.id`,
      args: [cafeId],
    },
    {
      sql: `SELECT t.id, t.label, t.area_id, t.size, t.free, t.x, t.y, t.rot, a.floor_id
            FROM cafe_tables t JOIN areas a ON a.id = t.area_id WHERE t.cafe_id = ? ORDER BY t.label`,
      args: [cafeId],
    },
  ]);
  return floors.rows.map((f) => ({
    id: Number(f.id),
    name: String(f.name),
    areas: areas.rows
      .filter((a) => a.floor_id === f.id)
      .map((a) => ({
        id: Number(a.id),
        name: String(a.name),
        kind: a.kind as AreaKind,
        setting: a.setting as AreaSetting,
        smoking: Number(a.smoking) === 1,
        x: Number(a.x),
        y: Number(a.y),
        w: Number(a.w),
        h: Number(a.h),
      })),
    tables: tables.rows
      .filter((t) => t.floor_id === f.id)
      .map((t) => ({
        id: Number(t.id),
        label: Number(t.label),
        areaId: Number(t.area_id),
        size: Number(t.size),
        free: Number(t.free) === 1,
        x: Number(t.x),
        y: Number(t.y),
        rot: Number(t.rot) as Rot,
      })),
  }));
}

export async function getPhotos(cafeId: number): Promise<Photo[]> {
  const result = await db().execute({
    sql: "SELECT id, area_id, key, width, height FROM photos WHERE cafe_id = ? ORDER BY id",
    args: [cafeId],
  });
  return result.rows.map((p) => ({
    id: Number(p.id),
    areaId: p.area_id == null ? null : Number(p.area_id),
    key: String(p.key),
    width: Number(p.width),
    height: Number(p.height),
  }));
}

export async function getCafeDetail(id: number): Promise<CafeDetail | null> {
  if (!Number.isInteger(id)) return null;
  const result = await db().execute({ sql: `SELECT ${DETAIL_COLUMNS} FROM cafes WHERE id = ?`, args: [id] });
  const row = result.rows[0];
  if (!row) return null;
  const [tables, floors, photos] = await Promise.all([tablesOf(id), getFloors(id), getPhotos(id)]);
  return {
    ...toCafe(row, tables),
    demo: Number(row.demo) === 1,
    address: String(row.address),
    landmark: String(row.landmark),
    priceFrom: Number(row.price_from),
    priceTo: Number(row.price_to),
    menu: JSON.parse(String(row.menu)),
    facilities: JSON.parse(String(row.facilities)),
    rules: JSON.parse(String(row.rules)),
    floors,
    photos,
  };
}

export async function getCafeByCode(code: string): Promise<MerchantCafe | null> {
  if (!code) return null;
  const cafe = await db().execute({ sql: `SELECT ${CAFE_COLUMNS} FROM cafes WHERE code = ?`, args: [code] });
  if (!cafe.rows[0]) return null;
  return toCafe(cafe.rows[0], await tablesOf(cafe.rows[0].id));
}

export type TableChange = { tableId: number; free: boolean } | { all: boolean } | { confirm: true };

// Changes set a state instead of toggling, so two staff devices tapping the same table agree.
// Every change, including a bare confirm, counts as staff vouching for the whole layout.
export async function changeTables(code: string, change: TableChange): Promise<MerchantCafe | null> {
  const cafe = await getCafeByCode(code);
  if (!cafe) return null;
  const now = Date.now();
  const statements: Statement[] = [
    { sql: "UPDATE cafes SET confirmed_at = ?, manual_at = ? WHERE id = ?", args: [now, now, cafe.id] },
  ];
  if ("tableId" in change) {
    statements.push({
      sql: "UPDATE cafe_tables SET free = ? WHERE id = ? AND cafe_id = ?",
      args: [Number(change.free), change.tableId, cafe.id],
    });
  } else if ("all" in change) {
    statements.push({ sql: "UPDATE cafe_tables SET free = ? WHERE cafe_id = ?", args: [Number(change.all), cafe.id] });
  }
  await db().batch(statements);
  return getCafeByCode(code);
}
