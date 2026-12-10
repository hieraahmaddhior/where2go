import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import { removePhoto } from "@/lib/admin";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const key = await removePhoto(Number((await params).id));
  if (!key) return NextResponse.json({ error: "Foto tidak ditemukan" }, { status: 404 });
  await getCloudflareContext().env.PHOTOS.delete(key);
  return NextResponse.json({ ok: true });
}
