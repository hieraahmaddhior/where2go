// Server-side validation for everything the admin pages send. Pure, so it is tested directly.
import { BOUNDS, contains, overlaps, tableRect, type Rot } from "./layout.ts";
import type { AreaKind, AreaSetting, MenuItem } from "./cafes.ts";
import { TABLE_SIZES } from "./occupancy.ts";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export type CafeInput = {
  name: string;
  area: string;
  address: string;
  landmark: string;
  lat: number;
  lng: number;
  opensMin: number;
  closesMin: number;
  priceFrom: number;
  priceTo: number;
  menu: MenuItem[];
  facilities: string[];
  rules: string[];
};

export type AreaInput = {
  id: number | null;
  key: string;
  name: string;
  kind: AreaKind;
  setting: AreaSetting;
  smoking: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type TableInput = { id: number | null; area: string; size: number; x: number; y: number; rot: Rot };
export type FloorInput = { id: number | null; name: string; areas: AreaInput[]; tables: TableInput[] };

class Invalid extends Error {}

function text(value: unknown, field: string, max: number, min = 1): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (s.length < min || s.length > max) throw new Invalid(`${field}: ${min}–${max} karakter`);
  return s;
}

function int(value: unknown, field: string, min: number, max: number): number {
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    throw new Invalid(`${field}: bilangan bulat ${min}–${max}`);
  }
  return value as number;
}

function num(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Invalid(`${field}: angka ${min}–${max}`);
  }
  return value;
}

function list<T>(value: unknown, field: string, max: number, each: (item: unknown, i: number) => T): T[] {
  if (!Array.isArray(value) || value.length > max) throw new Invalid(`${field}: maksimal ${max}`);
  return value.map(each);
}

function oneOf<T extends string>(value: unknown, field: string, options: readonly T[]): T {
  if (!options.includes(value as T)) throw new Invalid(`${field}: ${options.join("/")}`);
  return value as T;
}

const optionalId = (value: unknown, field: string) => (value == null ? null : int(value, field, 1, Number.MAX_SAFE_INTEGER));

function parse<T>(build: () => T): Parsed<T> {
  try {
    return { ok: true, value: build() };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    return { ok: false, error: "Data tidak valid" };
  }
}

const MAX_PRICE = 10_000_000;

export function parseCafe(body: unknown): Parsed<CafeInput> {
  return parse(() => {
    const b = (body ?? {}) as Record<string, unknown>;
    const priceFrom = int(b.priceFrom, "Harga dari", 0, MAX_PRICE);
    const priceTo = int(b.priceTo, "Harga sampai", 0, MAX_PRICE);
    if (priceTo !== 0 && priceTo < priceFrom) throw new Invalid("Harga sampai harus ≥ harga dari");
    return {
      name: text(b.name, "Nama", 100),
      area: text(b.area, "Daerah", 60),
      address: text(b.address, "Alamat", 200),
      landmark: text(b.landmark, "Patokan", 200, 0),
      lat: num(b.lat, "Lintang", -90, 90),
      lng: num(b.lng, "Bujur", -180, 180),
      opensMin: int(b.opensMin, "Jam buka", 0, 1439),
      closesMin: int(b.closesMin, "Jam tutup", 0, 1439),
      priceFrom,
      priceTo,
      menu: list(b.menu, "Menu", 50, (item, i) => {
        const m = (item ?? {}) as Record<string, unknown>;
        return {
          name: text(m.name, `Menu ${i + 1}`, 80),
          price: m.price == null ? null : int(m.price, `Harga menu ${i + 1}`, 0, MAX_PRICE),
          note: text(m.note ?? "", `Catatan menu ${i + 1}`, 120, 0),
        };
      }),
      facilities: list(b.facilities, "Fasilitas", 30, (item, i) => text(item, `Fasilitas ${i + 1}`, 100)),
      rules: list(b.rules, "Aturan", 30, (item, i) => text(item, `Aturan ${i + 1}`, 100)),
    };
  });
}

export function parseLayout(body: unknown): Parsed<FloorInput[]> {
  return parse(() => {
    const floors = list((body as { floors?: unknown })?.floors, "Lantai", 10, (raw, fi) => {
      const f = (raw ?? {}) as Record<string, unknown>;
      const label = `Lantai ${fi + 1}`;
      const areas = list(f.areas, `${label}: area`, 30, (rawArea, ai) => {
        const a = (rawArea ?? {}) as Record<string, unknown>;
        const area: AreaInput = {
          id: optionalId(a.id, "id area"),
          key: text(a.key, "key area", 40),
          name: text(a.name, `${label}: nama area ${ai + 1}`, 40),
          kind: oneOf(a.kind, "Jenis area", ["seating", "parking"] as const),
          setting: oneOf(a.setting, "Indoor/outdoor", ["indoor", "outdoor"] as const),
          smoking: a.smoking === true,
          x: int(a.x, "x", 0, BOUNDS.w - 1),
          y: int(a.y, "y", 0, BOUNDS.h - 1),
          w: int(a.w, "lebar", 2, BOUNDS.w),
          h: int(a.h, "tinggi", 2, BOUNDS.h),
        };
        if (!contains(BOUNDS, area)) throw new Invalid(`${area.name}: di luar denah`);
        return area;
      });
      const tables = list(f.tables, `${label}: meja`, 200, (rawTable, ti) => {
        const t = (rawTable ?? {}) as Record<string, unknown>;
        const table: TableInput = {
          id: optionalId(t.id, "id meja"),
          area: text(t.area, "area meja", 40),
          size: int(t.size, `Meja ${ti + 1}: kursi`, 2, 8),
          x: int(t.x, "x", 0, BOUNDS.w - 1),
          y: int(t.y, "y", 0, BOUNDS.h - 1),
          rot: oneOf(String(t.rot), "rotasi", ["0", "90"] as const) === "90" ? 90 : 0,
        };
        if (!TABLE_SIZES.includes(table.size)) throw new Invalid(`Meja ${ti + 1}: kursi 2, 4, 6, atau 8`);
        const area = areas.find((a) => a.key === table.area);
        if (!area || area.kind !== "seating") throw new Invalid(`Meja ${ti + 1}: harus di area duduk`);
        if (!contains(area, tableRect(table))) throw new Invalid(`Meja ${ti + 1}: keluar dari area ${area.name}`);
        return table;
      });
      tables.forEach((t, i) => {
        if (tables.slice(i + 1).some((u) => overlaps(tableRect(t), tableRect(u)))) {
          throw new Invalid(`${label}: ada meja yang bertumpuk`);
        }
      });
      if (new Set(areas.map((a) => a.key)).size !== areas.length) throw new Invalid("key area ganda");
      return { id: optionalId(f.id, "id lantai"), name: text(f.name, `Nama ${label.toLowerCase()}`, 40), areas, tables };
    });
    return floors;
  });
}
