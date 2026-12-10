import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import { addPhoto } from "@/lib/admin";
import { getPhotos } from "@/lib/cafes";
import { MAX_PHOTO_BYTES, photoType } from "@/lib/photos";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const cafeId = Number((await params).id);
  if (Number(request.headers.get("content-length")) > MAX_PHOTO_BYTES + 64 * 1024) return bad("Foto maksimal 2 MB");
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob) || file.size === 0) return bad("Pilih foto");
  if (file.size > MAX_PHOTO_BYTES) return bad("Foto maksimal 2 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = photoType(bytes);
  if (!type) return bad("Foto harus JPEG atau WebP");
  const width = Number(form!.get("width"));
  const height = Number(form!.get("height"));
  if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 4000)) return bad("Ukuran foto tidak valid");
  const areaId = form!.get("areaId") ? Number(form!.get("areaId")) : null;

  if (!(await getCloudflareContext().env.DB.prepare("SELECT 1 FROM cafes WHERE id = ?").bind(cafeId).first())) {
    return NextResponse.json({ error: "Kafe tidak ditemukan" }, { status: 404 });
  }
  const key = `${crypto.randomUUID()}.${type}`;
  await getCloudflareContext().env.PHOTOS.put(key, bytes, {
    httpMetadata: { contentType: type === "webp" ? "image/webp" : "image/jpeg" },
  });
  await addPhoto(cafeId, Number.isInteger(areaId) ? areaId : null, key, width, height);
  return NextResponse.json({ photos: await getPhotos(cafeId) }, { status: 201 });
}
