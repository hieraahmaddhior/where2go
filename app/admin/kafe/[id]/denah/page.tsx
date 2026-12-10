import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LayoutEditor } from "@/components/LayoutEditor";
import { TopNav } from "@/components/TopNav";
import { getCafeInput } from "@/lib/admin";
import { getFloors } from "@/lib/cafes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Denah kafe · where2go", robots: { index: false } };

export default async function LayoutPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const cafe = Number.isInteger(id) ? await getCafeInput(id) : null;
  if (!cafe) notFound();
  return (
    <>
      <TopNav link={{ href: `/admin/kafe/${id}`, label: cafe.name }} />
      <main className="page admin">
        <h1>Denah</h1>
        <LayoutEditor cafeId={id} initialFloors={await getFloors(id)} />
      </main>
    </>
  );
}
