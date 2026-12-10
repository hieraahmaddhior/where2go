import { NextResponse } from "next/server";
import { createCafe } from "@/lib/admin";
import { parseCafe } from "@/lib/validate";

export async function POST(request: Request) {
  const parsed = parseCafe(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  return NextResponse.json({ id: await createCafe(parsed.value) }, { status: 201 });
}
