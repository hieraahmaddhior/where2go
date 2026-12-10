import type { Metadata } from "next";
import { CafeForm } from "@/components/CafeForm";
import { TopNav } from "@/components/TopNav";

export const metadata: Metadata = { title: "Tambah kafe · where2go", robots: { index: false } };

export default function NewCafePage() {
  return (
    <div className="narrow">
      <TopNav link={{ href: "/admin", label: "Koleksi" }} />
      <main className="page admin">
        <h1>Tambah kafe</h1>
        <CafeForm />
      </main>
    </div>
  );
}
