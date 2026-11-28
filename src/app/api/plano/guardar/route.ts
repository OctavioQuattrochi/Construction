import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getMemberSession } from "@/lib/member-auth";
import { getObraAccess } from "@/lib/obra-access";
import { cleanAmbiente } from "@/lib/obra-ambientes";
import { DEFAULT_RUBROS } from "@/lib/obra-defaults";

export const runtime = "nodejs";

const schema = z
  .object({
    obraId: z.string().min(1).optional(),
    nuevaObra: z.string().trim().min(1).max(120).optional(),
    superficie: z.number().positive().max(100000).optional(),
    resumen: z.string().max(8000),
    items: z
      .array(
        z.object({
          label: z.string().min(1).max(160),
          ambiente: z.string().max(60).optional(),
          qty: z.number().nonnegative(),
          unit: z.string().max(40).optional(),
        })
      )
      .min(1)
      .max(120),
  })
  .refine((d) => d.obraId || d.nuevaObra, { message: "Elegí una obra." });

/** Guarda el estimado del plano en una obra (existente o nueva) + entrada en el libro de obra. */
export async function POST(req: Request) {
  const session = await getMemberSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  const { obraId, nuevaObra, superficie, resumen, items } = parsed.data;

  let id: string;
  if (obraId) {
    const access = await getObraAccess(obraId, session);
    if (!access) return NextResponse.json({ error: "Obra no encontrada." }, { status: 404 });
    if (!access.canEdit) {
      return NextResponse.json({ error: "No tenés permiso para cargar materiales en esta obra." }, { status: 403 });
    }
    id = obraId;
  } else {
    const obra = await db.obra.create({
      data: { memberId: session.id, name: nuevaObra!, surfaceM2: superficie ?? null },
    });
    await db.obraRubro.createMany({
      data: DEFAULT_RUBROS.map((name, i) => ({ obraId: obra.id, name, order: i })),
    });
    id = obra.id;
  }

  await db.obraMaterial.createMany({
    data: items.map((i) => ({
      obraId: id,
      label: i.label,
      ambiente: cleanAmbiente(i.ambiente),
      qty: i.qty,
      unit: i.unit ?? null,
      source: "plano",
    })),
  });
  await db.obraLog.create({
    data: { obraId: id, title: "Estimado desde el plano", note: resumen || null },
  });

  return NextResponse.json({ ok: true, obraId: id });
}
