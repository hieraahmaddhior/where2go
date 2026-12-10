// Replaces the demo cafes (demo = 1) in D1 and writes fresh cafe codes to data/demo-codes.txt.
// Cafes you logged yourself are never touched.
//   npm run seed            local D1 (what `next dev` uses)
//   npm run seed -- --remote  the deployed database
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { demoCafes } from "../lib/seed.ts";
import { BOUNDS } from "../lib/layout.ts";

const quote = (value: string | number | boolean) =>
  typeof value === "string" ? `'${value.replaceAll("'", "''")}'` : String(Number(value));

const now = Date.now();
const cafes = demoCafes(now);
const sql: string[] = ["DELETE FROM cafes WHERE demo = 1;"];
for (const c of cafes) {
  const cafe = `(SELECT id FROM cafes WHERE code = ${quote(c.code)})`;
  sql.push(
    `INSERT INTO cafes (name, area, lat, lng, address, landmark, price_from, facilities, rules, code,
       opens_min, closes_min, confirmed_at, heartbeat, sim_bias, demo, created_at)
     VALUES (${[c.name, c.area, c.lat, c.lng, c.address, c.landmark, c.priceFrom, JSON.stringify(c.facilities),
       JSON.stringify(c.rules), c.code, c.opensMin, c.closesMin, c.confirmedAt, c.heartbeat, c.bias, 1, now]
       .map(quote).join(", ")});`,
  );
  c.floors.forEach((floor, position) => {
    const floorId = `(SELECT id FROM floors WHERE cafe_id = ${cafe} AND position = ${position})`;
    sql.push(`INSERT INTO floors (cafe_id, name, position) VALUES (${cafe}, ${quote(floor.name)}, ${position});`);
    sql.push(
      `INSERT INTO areas (floor_id, name, kind, setting, smoking, x, y, w, h)
       VALUES (${floorId}, ${quote(floor.name)}, 'seating', ${quote(floor.setting)}, 0, 0, 0, ${BOUNDS.w}, ${BOUNDS.h});`,
    );
  });
  let label = 0;
  c.floors.forEach((floor, position) => {
    const areaId = `(SELECT a.id FROM areas a JOIN floors f ON f.id = a.floor_id WHERE f.cafe_id = ${cafe} AND f.position = ${position})`;
    for (const t of floor.tables) {
      sql.push(
        `INSERT INTO cafe_tables (cafe_id, area_id, label, size, free, x, y, rot)
         VALUES (${cafe}, ${areaId}, ${++label}, ${t.size}, ${quote(t.free)}, ${t.x}, ${t.y}, 0);`,
      );
    }
  });
}

mkdirSync("data", { recursive: true });
writeFileSync("data/seed.sql", sql.join("\n") + "\n");
const target = process.argv.includes("--remote") ? "--remote" : "--local";
execFileSync("npx", ["wrangler", "d1", "execute", "where2go", target, "--file", "data/seed.sql", "--yes"], { stdio: "inherit" });
writeFileSync(
  "data/demo-codes.txt",
  cafes.map((c) => `${c.code}  ${c.name}${c.note ? `  (${c.note})` : ""}`).join("\n") + "\n",
);
console.log(`Seeded ${cafes.length} demo cafes (${target.slice(2)}). Cafe codes: data/demo-codes.txt`);
