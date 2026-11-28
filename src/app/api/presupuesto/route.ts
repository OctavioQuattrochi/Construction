import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { checkRate } from "@/lib/rate-limit";
import { sendEmail, contactLeadEmail, leadNotifyTo } from "@/lib/mailer";
import { STORES } from "@/lib/directory/data";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2, "Ingresá tu nombre.").max(120),
  email: z.string().trim().email("Email inválido."),
  phone: z.string().max(40).optional().nullable().or(z.literal("")),
  zona: z.string().max(120).optional().or(z.literal("")),
  list: z.string().trim().min(10, "Contanos qué necesitás (mín. 10 caracteres).").max(6000),
  storeIds: z.array(z.string().max(80)).max(5).default([]),
  company: z.string().max(0).optional().nullable(), // honeypot
});

/**
 * Pedido de presupuesto a comercios de la zona. Por ahora llega a Mensajes del
 * panel (con los datos de contacto de cada comercio) y el equipo lo reenvía.
 */
export async function POST(req: Request) {
  const rate = checkRate(req, "presupuesto", 3, 10 * 60 * 1000);
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Demasiados pedidos. Esperá unos minutos e intentá de nuevo." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfter) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos inválidos." },
      { status: 400 }
    );
  }
  if (parsed.data.company) return NextResponse.json({ ok: true }); // honeypot

  const { name, email, phone, zona, list, storeIds } = parsed.data;
  const stores = STORES.filter((s) => storeIds.includes(s.id));
  if (!zona && stores.length === 0) {
    return NextResponse.json({ error: "Elegí tu zona o al menos un comercio." }, { status: 400 });
  }

  const where = zona || `${stores[0].localidad}, ${stores[0].provincia}`;
  const subject = `Pedido de presupuesto · ${where}`.slice(0, 160);
  const message = [
    `Zona: ${zona || "(no indicada)"}`,
    "",
    stores.length
      ? "Comercios elegidos:"
      : "No eligió comercios: sugerir comercios de su zona.",
    ...stores.map(
      (s) =>
        `• ${s.nombre} — ${s.localidad}, ${s.provincia}` +
        (s.telefono ? ` · Tel. ${s.telefono}` : "") +
        (s.web ? ` · ${s.web}` : s.ficha ? ` · ${s.ficha}` : "")
    ),
    "",
    "Lista de materiales:",
    list,
  ].join("\n");

  try {
    await db.contactMessage.create({
      data: { name, email, phone: phone || null, subject, service: "Pedido de presupuesto", message },
    });
  } catch (error) {
    console.error("presupuesto error", error);
    return NextResponse.json({ error: "No pudimos enviar tu pedido. Probá de nuevo." }, { status: 500 });
  }

  const to = leadNotifyTo();
  if (to) {
    const { subject: s, html } = contactLeadEmail({
      name,
      email,
      phone: phone || null,
      subject,
      service: "Pedido de presupuesto",
      message,
    });
    await sendEmail({ to, subject: s, html, replyTo: email });
  }

  return NextResponse.json({ ok: true });
}
