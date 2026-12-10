import { NextResponse } from "next/server";
import { saveLayout } from "@/lib/admin";
import { getFloors } from "@/lib/cafes";
import { parseLayout } from "@/lib/validate";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = parseLayout(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const id = Number((await params).id);
  const saved = await saveLayout(id, parsed.value);
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 400 });
  // The saved layout comes back with real ids, so the editor's next save updates instead of inserting.
  return NextResponse.json({ floors: await getFloors(id) });
}
