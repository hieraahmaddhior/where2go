import { NextResponse } from "next/server";
import { updateCafe } from "@/lib/admin";
import { parseCafe } from "@/lib/validate";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = parseCafe(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const updated = await updateCafe(Number((await params).id), parsed.value);
  return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Kafe tidak ditemukan" }, { status: 404 });
}
