import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CafeForm } from "@/components/CafeForm";
import { PhotoManager } from "@/components/PhotoManager";
import { TopNav } from "@/components/TopNav";
import { getCafeInput, getMerchantCode } from "@/lib/admin";
import { getFloors, getPhotos } from "@/lib/cafes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ubah kafe · where2go", robots: { index: false } };

export default async function EditCafePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const cafe = Number.isInteger(id) ? await getCafeInput(id) : null;
  if (!cafe) notFound();
  const [code, floors, photos] = await Promise.all([getMerchantCode(id), getFloors(id), getPhotos(id)]);
  const areas = floors.flatMap((f) => f.areas.map((a) => ({ id: a.id, name: f.name === a.name ? a.name : `${f.name} · ${a.name}` })));
  return (
    <div className="narrow">
      <TopNav link={{ href: "/admin", label: "Koleksi" }} />
      <main className="page admin">
        <h1>{cafe.name}</h1>
        <p className="merchant-sub">
          Kode staf: <strong className="admin-code">{code}</strong> · <Link href={`/kafe/${id}`}>Lihat halaman kafe</Link>
        </p>
        <Link className="button button-secondary admin-add" href={`/admin/kafe/${id}/denah`}>
          Atur denah ({floors.length} lantai)
        </Link>
        <CafeForm id={id} initial={cafe} />
        <PhotoManager cafeId={id} initialPhotos={photos} areas={areas} />
      </main>
    </div>
  );
}
