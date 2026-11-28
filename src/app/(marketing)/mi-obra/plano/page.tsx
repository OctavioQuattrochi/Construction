import type { Metadata } from "next";
import Link from "next/link";
import { FileScan, LogIn } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { getMemberSession } from "@/lib/member-auth";
import { PlanoClient } from "@/components/plano/plano-client";

// Beta: fuera del menú y de los buscadores hasta que esté pulido.
export const metadata: Metadata = {
  title: "Estimar materiales desde el plano (beta)",
  description: "Subí el plano de tu obra y obtené un estimado de materiales por ambiente.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function PlanoPage() {
  const member = await getMemberSession();

  return (
    <>
      <PageHeader
        eyebrow="Mi obra · Beta"
        title={
          <>
            Del plano a la <span className="text-gradient-amber">lista de materiales</span>
          </>
        }
        description="Subí el plano de tu obra, marcá una cota conocida y los ambientes, respondé unas preguntas clave y te armamos un estimado de materiales por ambiente."
      />
      <section className="container-x py-12">
        {!member ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-ink-100 bg-white p-8 text-center shadow-soft">
            <FileScan className="mx-auto h-10 w-10 text-amber-500" />
            <h2 className="mt-4 font-display text-xl font-semibold text-ink-900">Ingresá para medir tu plano</h2>
            <p className="mt-2 text-ink-500">El estimado se guarda en tu obra, así lo seguís completando.</p>
            <Link
              href="/ingresar"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 font-semibold text-ink-950 hover:bg-amber-600"
            >
              <LogIn className="h-4 w-4" /> Ingresar
            </Link>
          </div>
        ) : (
          <PlanoClient />
        )}
      </section>
    </>
  );
}
