"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { MenuItem } from "@/lib/cafes";
import { formatClock } from "@/lib/occupancy";
import type { CafeInput } from "@/lib/validate";

const EMPTY: CafeInput = {
  name: "",
  area: "",
  address: "",
  landmark: "",
  lat: 0,
  lng: 0,
  opensMin: 8 * 60,
  closesMin: 22 * 60,
  priceFrom: 0,
  priceTo: 0,
  menu: [],
  facilities: [],
  rules: [],
};

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const toTime = (minutes: number) => formatClock(minutes).replace(".", ":");
const lines = (text: string) => text.split("\n").map((s) => s.trim()).filter(Boolean);
// Accepts what Google Maps copies: "-7.7612526, 110.3937996".
function parseCoords(text: string): { lat: number; lng: number } | null {
  const match = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  return match ? { lat: Number(match[1]), lng: Number(match[2]) } : null;
}
const rupiah = (text: string) => Number(text.replace(/\D/g, "") || 0);

export function CafeForm({ id, initial }: { id?: number; initial?: CafeInput }) {
  const router = useRouter();
  const start = initial ?? EMPTY;
  const [cafe, setCafe] = useState(start);
  const [coords, setCoords] = useState(initial ? `${start.lat}, ${start.lng}` : "");
  const [facilities, setFacilities] = useState(start.facilities.join("\n"));
  const [rules, setRules] = useState(start.rules.join("\n"));
  const [menu, setMenu] = useState<MenuItem[]>(start.menu);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof CafeInput>(key: K, value: CafeInput[K]) => {
    setCafe((c) => ({ ...c, [key]: value }));
    setSaved(false);
  };
  const setItem = (index: number, patch: Partial<MenuItem>) => {
    setMenu((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
    setSaved(false);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const point = parseCoords(coords);
    if (!point) return setError("Koordinat: tempel dari Google Maps, contoh -7.7612, 110.3937");
    setBusy(true);
    setError("");
    const body: CafeInput = {
      ...cafe,
      ...point,
      facilities: lines(facilities),
      rules: lines(rules),
      menu: menu.filter((item) => item.name.trim()),
    };
    try {
      const response = await fetch(id ? `/api/admin/cafes/${id}` : "/api/admin/cafes", {
        method: id ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as { id?: number; error?: string };
      if (!response.ok) setError(data.error ?? "Gagal menyimpan. Coba lagi.");
      else if (!id && data.id) return router.push(`/admin/kafe/${data.id}`);
      else {
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError("Tidak bisa terhubung ke where2go. Periksa koneksi lalu coba lagi.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="admin-form">
      <div className="field">
        <label htmlFor="name">Nama kafe</label>
        <input id="name" className="text-input" value={cafe.name} onChange={(e) => set("name", e.target.value)} maxLength={100} required />
      </div>
      <div className="field">
        <label htmlFor="area">Daerah</label>
        <input id="area" className="text-input" value={cafe.area} onChange={(e) => set("area", e.target.value)} maxLength={60} placeholder="Gejayan" required />
      </div>
      <div className="field">
        <label htmlFor="address">Alamat</label>
        <input id="address" className="text-input" value={cafe.address} onChange={(e) => set("address", e.target.value)} maxLength={200} required />
      </div>
      <div className="field">
        <label htmlFor="landmark">Patokan (opsional)</label>
        <input id="landmark" className="text-input" value={cafe.landmark} onChange={(e) => set("landmark", e.target.value)} maxLength={200} />
      </div>
      <div className="field">
        <label htmlFor="coords">Koordinat</label>
        <input
          id="coords"
          className="text-input"
          value={coords}
          onChange={(e) => {
            setCoords(e.target.value);
            setSaved(false);
          }}
          placeholder="-7.7612, 110.3937"
          inputMode="decimal"
          required
        />
        <p className="field-hint">Di Google Maps, tekan lama titik kafe lalu salin angkanya.</p>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="opens">Buka</label>
          <input id="opens" type="time" className="text-input" value={toTime(cafe.opensMin)} onChange={(e) => e.target.value && set("opensMin", toMinutes(e.target.value))} required />
        </div>
        <div className="field">
          <label htmlFor="closes">Tutup</label>
          <input id="closes" type="time" className="text-input" value={toTime(cafe.closesMin)} onChange={(e) => e.target.value && set("closesMin", toMinutes(e.target.value))} required />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="price-from">Harga dari (Rp)</label>
          <input id="price-from" className="text-input" inputMode="numeric" value={cafe.priceFrom || ""} onChange={(e) => set("priceFrom", rupiah(e.target.value))} placeholder="15000" />
        </div>
        <div className="field">
          <label htmlFor="price-to">Sampai (Rp)</label>
          <input id="price-to" className="text-input" inputMode="numeric" value={cafe.priceTo || ""} onChange={(e) => set("priceTo", rupiah(e.target.value))} placeholder="45000" />
        </div>
      </div>

      <fieldset className="field menu-fieldset">
        <legend>Menu rekomendasi</legend>
        {menu.map((item, index) => (
          <div className="menu-row" key={index}>
            <input className="text-input" aria-label={`Nama menu ${index + 1}`} placeholder="Es kopi susu" value={item.name} onChange={(e) => setItem(index, { name: e.target.value })} maxLength={80} />
            <input className="text-input" aria-label={`Harga menu ${index + 1}`} placeholder="Rp" inputMode="numeric" value={item.price ?? ""} onChange={(e) => setItem(index, { price: e.target.value ? rupiah(e.target.value) : null })} />
            <input className="text-input menu-note" aria-label={`Catatan menu ${index + 1}`} placeholder="Catatan (opsional)" value={item.note} onChange={(e) => setItem(index, { note: e.target.value })} maxLength={120} />
            <button type="button" className="button button-secondary" onClick={() => setMenu((items) => items.filter((_, i) => i !== index))}>
              Hapus
            </button>
          </div>
        ))}
        <button type="button" className="button button-secondary" onClick={() => setMenu((items) => [...items, { name: "", price: null, note: "" }])}>
          Tambah menu
        </button>
      </fieldset>

      <div className="field">
        <label htmlFor="facilities">Fasilitas (satu per baris)</label>
        <textarea id="facilities" className="text-input text-area" rows={4} value={facilities} onChange={(e) => setFacilities(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="rules">Aturan (satu per baris)</label>
        <textarea id="rules" className="text-input text-area" rows={3} value={rules} onChange={(e) => setRules(e.target.value)} />
      </div>

      <div className="field">
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-primary" disabled={busy}>
          {busy ? "Menyimpan…" : id ? "Simpan" : "Tambah kafe"}
        </button>
        {saved && (
          <p className="notice" role="status">
            Tersimpan.
          </p>
        )}
      </div>
    </form>
  );
}
