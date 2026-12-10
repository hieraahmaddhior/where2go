import type { Metadata } from "next";
import Link from "next/link";
import { TopNav } from "@/components/TopNav";
import { listAdminCafes } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Koleksi kafe · where2go", robots: { index: false } };

export default async function AdminPage() {
  const cafes = await listAdminCafes();
  return (
    <div className="narrow">
      <TopNav link={{ href: "/", label: "Cari kafe" }} />
      <main className="page admin">
        <h1>Koleksi kafe</h1>
        <Link className="button button-primary admin-add" href="/admin/kafe/baru">
          Tambah kafe
        </Link>
        <ul className="admin-list">
          {cafes.map((cafe) => (
            <li key={cafe.id}>
              <Link href={`/admin/kafe/${cafe.id}`} className="admin-list-name">
                {cafe.name}
              </Link>
              <span className="admin-list-meta">
                {cafe.area} · {cafe.floors} lantai · {cafe.tables} meja · {cafe.photos} foto
                {cafe.demo && " · demo"}
              </span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
