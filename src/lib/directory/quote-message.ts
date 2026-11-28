/**
 * Lee el texto de un "Pedido de presupuesto" (armado por /api/presupuesto) para
 * que el panel pueda reenviarlo a cada comercio.
 * Formato de cada comercio: "• Nombre — Localidad, Provincia · Tel. X · https://…"
 */
export type QuoteStore = { nombre: string; lugar: string; tel: string | null; url: string | null };

export function parseQuote(message: string) {
  const lines = message.split("\n");
  const stores: QuoteStore[] = lines
    .filter((l) => l.startsWith("• "))
    .map((l) => {
      const [head, ...rest] = l.slice(2).split(" · ");
      const [nombre, lugar = ""] = head.split(" — ");
      return {
        nombre: nombre.trim(),
        lugar: lugar.trim(),
        tel: rest.find((r) => r.startsWith("Tel. "))?.slice(5).trim() ?? null,
        url: rest.find((r) => /^https?:\/\//.test(r.trim()))?.trim() ?? null,
      };
    });
  const marker = "Lista de materiales:\n";
  const i = message.indexOf(marker);
  return {
    zona: lines.find((l) => l.startsWith("Zona: "))?.slice(6).trim() ?? "",
    list: i >= 0 ? message.slice(i + marker.length).trim() : message.trim(),
    stores,
  };
}

/** Teléfono argentino → número para wa.me (549 + característica + número). */
export function waNumber(tel: string | null): string | null {
  let d = (tel ?? "").replace(/\D/g, "");
  if (d.startsWith("54")) d = d.slice(2);
  if (d.startsWith("9")) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  return d.length >= 8 && d.length <= 11 ? `549${d}` : null;
}
