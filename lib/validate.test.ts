import assert from "node:assert/strict";
import test from "node:test";
import { parseCafe, parseLayout } from "./validate.ts";

const cafe = {
  name: "Kopi Uji",
  area: "Gejayan",
  address: "Jl. Uji 1",
  landmark: "",
  lat: -7.76,
  lng: 110.39,
  opensMin: 420,
  closesMin: 1320,
  priceFrom: 15000,
  priceTo: 40000,
  menu: [{ name: "Es kopi susu", price: 18000, note: "" }],
  facilities: ["Wi-Fi"],
  rules: [],
};

test("a complete cafe passes; bad price range and long names fail", () => {
  assert.equal(parseCafe(cafe).ok, true);
  assert.equal(parseCafe({ ...cafe, priceTo: 1000 }).ok, false);
  assert.equal(parseCafe({ ...cafe, name: "x".repeat(101) }).ok, false);
  assert.equal(parseCafe({ ...cafe, lat: "-7" }).ok, false);
  assert.equal(parseCafe(null).ok, false);
});

const area = { key: "a", name: "Dalam", kind: "seating", setting: "indoor", smoking: false, x: 0, y: 0, w: 10, h: 10 };
const floor = (tables: unknown[], areas: unknown[] = [area]) => ({ floors: [{ name: "Lantai 1", areas, tables }] });

test("tables must sit inside a seating area without overlapping", () => {
  assert.equal(parseLayout(floor([{ area: "a", size: 4, x: 0, y: 0, rot: 0 }])).ok, true);
  assert.equal(parseLayout(floor([{ area: "a", size: 4, x: 8, y: 0, rot: 0 }])).ok, false);
  assert.equal(parseLayout(floor([{ area: "a", size: 3, x: 0, y: 0, rot: 0 }])).ok, false);
  assert.equal(
    parseLayout(floor([{ area: "a", size: 4, x: 0, y: 0, rot: 0 }, { area: "a", size: 2, x: 1, y: 1, rot: 0 }])).ok,
    false,
  );
  const parking = { ...area, kind: "parking" };
  assert.equal(parseLayout(floor([{ area: "a", size: 2, x: 0, y: 0, rot: 0 }], [parking])).ok, false);
  assert.equal(parseLayout(floor([], [{ ...area, kind: "rooftop" }])).ok, false);
});
