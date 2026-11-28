import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { DirectoryClient } from "@/components/directory/directory-client";
import { getMemberSession } from "@/lib/member-auth";
import { getObraAccess } from "@/lib/obra-access";
import { db } from "@/lib/db";
import { materialsAsText } from "@/lib/obra-ambientes";

export const metadata: Metadata = {
  title: "Dónde comprar materiales cerca tuyo",
  description:
    "Corralones, ferreterías, aberturas y comercios de materiales de construcción en todo el país. Usá tu ubicación o elegí otra zona y pedí presupuesto a varios comercios.",
};

/** Si viene de Mi Obra (?obra=id), precarga la lista de materiales pendientes. */
async function obraPrefill(obraId?: string) {
  if (!obraId) return {};
  const member = await getMemberSession();
  if (!member) return {};
  const access = await getObraAccess(obraId, { id: member.id, email: member.email });
  if (!access) return {};
  const obra = await db.obra.findUnique({
    where: { id: obraId },
    select: {
      name: true,
      materials: {
        where: { status: "necesario" },
        orderBy: { createdAt: "asc" },
        select: { label: true, qty: true, unit: true, unitPrice: true, ambiente: true },
      },
    },
  });
  if (!obra || obra.materials.length === 0) return {};
  return { prefillList: materialsAsText(obra.materials), obraName: obra.name };
}

export default async function DondeComprarPage({
  searchParams,
}: {
  searchParams: Promise<{ obra?: string }>;
}) {
  const { obra } = await searchParams;
  const prefill = await obraPrefill(obra).catch(() => ({}));

  return (
    <>
      <PageHeader
        eyebrow="Dónde comprar"
        title={
          <>
            Comercios de materiales <span className="text-gradient-amber">cerca tuyo</span>
          </>
        }
        description="Corralones, ferreterías, aberturas y más en todo el país. Usá tu ubicación o elegí otra zona, y pedí presupuesto a varios comercios con un solo formulario."
      />
      <section className="container-x -mt-8 pb-24">
        <DirectoryClient {...prefill} />
      </section>
    </>
  );
}
