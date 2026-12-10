-- Never edit a migration that has been applied; add a new numbered file instead.
CREATE TABLE cafes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  address TEXT NOT NULL,
  landmark TEXT NOT NULL DEFAULT '',
  price_from INTEGER NOT NULL DEFAULT 0,
  price_to INTEGER NOT NULL DEFAULT 0,
  menu TEXT NOT NULL DEFAULT '[]',
  facilities TEXT NOT NULL DEFAULT '[]',
  rules TEXT NOT NULL DEFAULT '[]',
  code TEXT NOT NULL UNIQUE,
  opens_min INTEGER NOT NULL,
  closes_min INTEGER NOT NULL,
  confirmed_at INTEGER NOT NULL DEFAULT 0,
  manual_at INTEGER NOT NULL DEFAULT 0,
  heartbeat INTEGER NOT NULL DEFAULT 0,
  sim_bias REAL NOT NULL DEFAULT 0.5,
  -- 1 for the invented demo cafes; `npm run seed` replaces only these.
  demo INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE floors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cafe_id INTEGER NOT NULL REFERENCES cafes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX floors_cafe ON floors(cafe_id);

-- Positions and sizes are grid cells (see lib/layout.ts).
CREATE TABLE areas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  floor_id INTEGER NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('seating', 'parking')),
  setting TEXT NOT NULL CHECK (setting IN ('indoor', 'outdoor')),
  smoking INTEGER NOT NULL DEFAULT 0,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  w INTEGER NOT NULL CHECK (w > 0),
  h INTEGER NOT NULL CHECK (h > 0)
);
CREATE INDEX areas_floor ON areas(floor_id);

CREATE TABLE cafe_tables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cafe_id INTEGER NOT NULL REFERENCES cafes(id) ON DELETE CASCADE,
  area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  label INTEGER NOT NULL,
  size INTEGER NOT NULL CHECK (size IN (2, 4, 6, 8)),
  free INTEGER NOT NULL DEFAULT 1,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  rot INTEGER NOT NULL DEFAULT 0 CHECK (rot IN (0, 90))
);
CREATE INDEX cafe_tables_cafe ON cafe_tables(cafe_id);

-- A photo whose area is deleted falls back to the cafe instead of disappearing.
CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cafe_id INTEGER NOT NULL REFERENCES cafes(id) ON DELETE CASCADE,
  area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
  key TEXT NOT NULL UNIQUE,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX photos_cafe ON photos(cafe_id);

CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT INTO meta (key, value) VALUES ('last_sim_at', 0);
