// Owner-only writes. Callers are admin routes, which middleware.ts gates behind Cloudflare Access.
import { db, type Arg, type Statement } from "./db.ts";
import { randomCode } from "./seed.ts";
import type { CafeInput, FloorInput } from "./validate.ts";

export type AdminCafe = { id: number; name: string; area: string; demo: boolean; floors: number; tables: number; photos: number };

export async function listAdminCafes(): Promise<AdminCafe[]> {
  const result = await db().execute(
    `SELECT c.id, c.name, c.area, c.demo,
       (SELECT COUNT(*) FROM floors f WHERE f.cafe_id = c.id) AS floors,
       (SELECT COUNT(*) FROM cafe_tables t WHERE t.cafe_id = c.id) AS tables,
       (SELECT COUNT(*) FROM photos p WHERE p.cafe_id = c.id) AS photos
     FROM cafes c ORDER BY c.demo, c.created_at DESC, c.id DESC`,
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    area: String(r.area),
    demo: Number(r.demo) === 1,
    floors: Number(r.floors),
    tables: Number(r.tables),
    photos: Number(r.photos),
  }));
}

export async function getCafeInput(id: number): Promise<CafeInput | null> {
  const result = await db().execute({ sql: "SELECT * FROM cafes WHERE id = ?", args: [id] });
  const r = result.rows[0];
  if (!r) return null;
  return {
    name: String(r.name),
    area: String(r.area),
    address: String(r.address),
    landmark: String(r.landmark),
    lat: Number(r.lat),
    lng: Number(r.lng),
    opensMin: Number(r.opens_min),
    closesMin: Number(r.closes_min),
    priceFrom: Number(r.price_from),
    priceTo: Number(r.price_to),
    menu: JSON.parse(String(r.menu)),
    facilities: JSON.parse(String(r.facilities)),
    rules: JSON.parse(String(r.rules)),
  };
}

const cafeArgs = (c: CafeInput): Arg[] => [
  c.name,
  c.area,
  c.address,
  c.landmark,
  c.lat,
  c.lng,
  c.opensMin,
  c.closesMin,
  c.priceFrom,
  c.priceTo,
  JSON.stringify(c.menu),
  JSON.stringify(c.facilities),
  JSON.stringify(c.rules),
];

// A new cafe gets a merchant code but no heartbeat, so it stays off the live board until its
// staff log in and confirm their tables.
export async function createCafe(c: CafeInput): Promise<number> {
  const result = await db().execute({
    sql: `INSERT INTO cafes (name, area, address, landmark, lat, lng, opens_min, closes_min, price_from, price_to,
            menu, facilities, rules, code, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [...cafeArgs(c), randomCode(), Date.now()],
  });
  return result.lastInsertRowid;
}

export async function updateCafe(id: number, c: CafeInput): Promise<boolean> {
  const result = await db().execute({
    sql: `UPDATE cafes SET name = ?, area = ?, address = ?, landmark = ?, lat = ?, lng = ?, opens_min = ?,
            closes_min = ?, price_from = ?, price_to = ?, menu = ?, facilities = ?, rules = ?
          WHERE id = ?`,
    args: [...cafeArgs(c), id],
  });
  return result.rowsAffected === 1;
}

export async function getMerchantCode(id: number): Promise<string | null> {
  const result = await db().execute({ sql: "SELECT code FROM cafes WHERE id = ?", args: [id] });
  return result.rows[0] ? String(result.rows[0].code) : null;
}

const placeholders = (n: number) => Array(n).fill("?").join(", ");

export type SaveResult = { ok: true } | { ok: false; error: string };

// Replaces a cafe's layout in one D1 transaction. Existing rows are updated in place, so table
// ids (and their free/taken state and labels) survive edits; new floors and areas get explicit
// ids so tables in the same batch can point at them.
export async function saveLayout(cafeId: number, floors: FloorInput[]): Promise<SaveResult> {
  const client = db();
  const [cafe, owned, maxIds] = await client.batch([
    { sql: "SELECT id FROM cafes WHERE id = ?", args: [cafeId] },
    {
      sql: `SELECT 'floor' AS kind, id FROM floors WHERE cafe_id = ?1
            UNION ALL SELECT 'area', a.id FROM areas a JOIN floors f ON f.id = a.floor_id WHERE f.cafe_id = ?1
            UNION ALL SELECT 'table', id FROM cafe_tables WHERE cafe_id = ?1`,
      args: [cafeId],
    },
    {
      sql: `SELECT (SELECT COALESCE(MAX(id), 0) FROM floors) AS floor, (SELECT COALESCE(MAX(id), 0) FROM areas) AS area,
              (SELECT COALESCE(MAX(label), 0) FROM cafe_tables WHERE cafe_id = ?) AS label`,
      args: [cafeId],
    },
  ]);
  if (!cafe.rows[0]) return { ok: false, error: "Kafe tidak ditemukan" };

  const mine = (kind: string) => new Set(owned.rows.filter((r) => r.kind === kind).map((r) => Number(r.id)));
  const ownedIds = { floor: mine("floor"), area: mine("area"), table: mine("table") };
  // Ids from the client must already belong to this cafe; anything else is tampering.
  const sent = {
    floor: floors.map((f) => f.id),
    area: floors.flatMap((f) => f.areas.map((a) => a.id)),
    table: floors.flatMap((f) => f.tables.map((t) => t.id)),
  };
  for (const kind of ["floor", "area", "table"] as const) {
    if (sent[kind].some((id) => id !== null && !ownedIds[kind].has(id))) return { ok: false, error: "Data denah tidak cocok" };
  }

  let nextFloor = Number(maxIds.rows[0].floor);
  let nextArea = Number(maxIds.rows[0].area);
  let nextLabel = Number(maxIds.rows[0].label);
  const statements: Statement[] = [];
  const keep = (kind: "floor" | "area" | "table") => sent[kind].filter((id): id is number => id !== null);

  floors.forEach((floor, position) => {
    const floorId = floor.id ?? ++nextFloor;
    statements.push(
      floor.id
        ? { sql: "UPDATE floors SET name = ?, position = ? WHERE id = ?", args: [floor.name, position, floorId] }
        : { sql: "INSERT INTO floors (id, cafe_id, name, position) VALUES (?, ?, ?, ?)", args: [floorId, cafeId, floor.name, position] },
    );
    const areaIds = new Map<string, number>();
    for (const a of floor.areas) {
      const areaId = a.id ?? ++nextArea;
      areaIds.set(a.key, areaId);
      const values: Arg[] = [a.name, a.kind, a.setting, Number(a.smoking), a.x, a.y, a.w, a.h];
      statements.push(
        a.id
          ? {
              sql: "UPDATE areas SET name = ?, kind = ?, setting = ?, smoking = ?, x = ?, y = ?, w = ?, h = ?, floor_id = ? WHERE id = ?",
              args: [...values, floorId, areaId],
            }
          : {
              sql: "INSERT INTO areas (name, kind, setting, smoking, x, y, w, h, floor_id, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
              args: [...values, floorId, areaId],
            },
      );
    }
    for (const t of floor.tables) {
      const areaId = areaIds.get(t.area)!;
      statements.push(
        t.id
          ? { sql: "UPDATE cafe_tables SET area_id = ?, size = ?, x = ?, y = ?, rot = ? WHERE id = ?", args: [areaId, t.size, t.x, t.y, t.rot, t.id] }
          : {
              sql: "INSERT INTO cafe_tables (cafe_id, area_id, label, size, x, y, rot) VALUES (?, ?, ?, ?, ?, ?, ?)",
              args: [cafeId, areaId, ++nextLabel, t.size, t.x, t.y, t.rot],
            },
      );
    }
  });

  // Deletes last, after kept tables and areas have moved out, so cascades only remove what is gone.
  for (const [kind, table] of [["table", "cafe_tables"], ["area", "areas"], ["floor", "floors"]] as const) {
    const gone = [...ownedIds[kind]].filter((id) => !keep(kind).includes(id));
    if (gone.length) statements.push({ sql: `DELETE FROM ${table} WHERE id IN (${placeholders(gone.length)})`, args: gone });
  }

  await client.batch(statements);
  return { ok: true };
}

export async function addPhoto(cafeId: number, areaId: number | null, key: string, width: number, height: number) {
  // The area must belong to this cafe, or the photo goes on the cafe itself.
  await db().execute({
    sql: `INSERT INTO photos (cafe_id, area_id, key, width, height, created_at)
          VALUES (?1, (SELECT a.id FROM areas a JOIN floors f ON f.id = a.floor_id WHERE a.id = ?2 AND f.cafe_id = ?1), ?3, ?4, ?5, ?6)`,
    args: [cafeId, areaId, key, width, height, Date.now()],
  });
}

// Returns the R2 key to delete, or null when the photo does not exist.
export async function removePhoto(id: number): Promise<string | null> {
  const result = await db().execute({ sql: "DELETE FROM photos WHERE id = ? RETURNING key", args: [id] });
  return result.rows[0] ? String(result.rows[0].key) : null;
}
