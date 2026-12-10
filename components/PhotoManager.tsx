"use client";

import { useState } from "react";
import type { Photo } from "@/lib/cafes";

const MAX_SIDE = 1600;

// Resized in the browser before upload: Workers cannot run an image library, and a phone photo
// shrinks from ~4 MB to ~200 KB. Falls back to JPEG where canvas cannot encode WebP (older Safari).
async function shrink(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));
  let blob = await encode("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg");
  if (!blob) throw new Error("encode");
  return { blob, width, height };
}

export function PhotoManager({
  cafeId,
  initialPhotos,
  areas,
}: {
  cafeId: number;
  initialPhotos: Photo[];
  areas: { id: number; name: string }[];
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [areaId, setAreaId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const areaName = (id: number | null) => areas.find((a) => a.id === id)?.name ?? "Kafe";

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setMessage("");
    try {
      for (const file of Array.from(files)) {
        const { blob, width, height } = await shrink(file);
        const form = new FormData();
        form.append("file", blob);
        form.append("width", String(width));
        form.append("height", String(height));
        if (areaId) form.append("areaId", areaId);
        const response = await fetch(`/api/admin/cafes/${cafeId}/photos`, { method: "POST", body: form });
        const data = (await response.json().catch(() => ({}))) as { photos?: Photo[]; error?: string };
        if (!response.ok || !data.photos) throw new Error(data.error ?? "Gagal mengunggah foto.");
        setPhotos(data.photos);
      }
    } catch (error) {
      setMessage(error instanceof Error && error.message !== "encode" ? error.message : "Foto tidak bisa dibaca.");
    }
    setBusy(false);
  }

  async function remove(photo: Photo) {
    if (!confirm("Hapus foto ini?")) return;
    const response = await fetch(`/api/admin/photos/${photo.id}`, { method: "DELETE" });
    if (response.ok) setPhotos((all) => all.filter((p) => p.id !== photo.id));
    else setMessage("Gagal menghapus foto.");
  }

  return (
    <section className="detail-section" aria-labelledby="photos-title">
      <h2 id="photos-title">Foto</h2>
      <div className="field">
        <label htmlFor="photo-area">Foto untuk</label>
        <select id="photo-area" className="text-input" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
          <option value="">Kafe (tampak depan, menu, umum)</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <label className="button button-secondary photo-pick" aria-disabled={busy || undefined}>
          {busy ? "Mengunggah…" : "Pilih foto"}
          <input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
        </label>
        {message && (
          <p className="field-error" role="alert">
            {message}
          </p>
        )}
      </div>
      <ul className="photo-grid admin-photos">
        {photos.map((photo) => (
          <li key={photo.id}>
            <img src={`/api/photos/${photo.key}`} alt={`Foto ${areaName(photo.areaId)}`} width={photo.width} height={photo.height} loading="lazy" />
            <span className="admin-list-meta">{areaName(photo.areaId)}</span>
            <button className="button button-text-link" onClick={() => remove(photo)}>
              Hapus
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
