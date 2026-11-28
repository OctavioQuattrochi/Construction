/**
 * Ambientes de una obra (cocina, baño de arriba…): agrupan los materiales para
 * que una refacción se pueda presupuestar por ambiente. Es texto libre con
 * sugerencias; se agrupa sin distinguir mayúsculas.
 */
export const AMBIENTES_SUGERIDOS = [
  "Cocina",
  "Living",
  "Comedor",
  "Baño",
  "Dormitorio",
  "Lavadero",
  "Patio",
  "Fachada / exterior",
  "Toda la obra",
];

export function cleanAmbiente(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 60) : "";
  return s || null;
}

type Groupable = { ambiente: string | null; qty: number; unitPrice: number | null };

export function groupByAmbiente<T extends Groupable>(items: T[]) {
  const map = new Map<string, { name: string | null; items: T[] }>();
  for (const it of items) {
    const name = cleanAmbiente(it.ambiente);
    const key = name?.toLowerCase() ?? "";
    if (!map.has(key)) map.set(key, { name, items: [] });
    map.get(key)!.items.push(it);
  }
  return [...map.values()]
    .map((g) => ({
      ...g,
      subtotal: g.items.reduce((s, i) => s + (i.unitPrice ? i.unitPrice * i.qty : 0), 0),
    }))
    .sort((a, b) =>
      a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name, "es")
    );
}

/** Lista de materiales en texto, agrupada por ambiente (para pedir presupuesto). */
export function materialsAsText(
  items: (Groupable & { label: string; unit: string | null })[]
): string {
  const groups = groupByAmbiente(items);
  const named = groups.some((g) => g.name !== null);
  return groups
    .map((g) => {
      const lines = g.items.map((i) => `- ${i.label}: ${i.qty} ${i.unit ?? ""}`.trimEnd());
      return named ? `${g.name ?? "Sin ambiente"}:\n${lines.join("\n")}` : lines.join("\n");
    })
    .join("\n\n");
}
