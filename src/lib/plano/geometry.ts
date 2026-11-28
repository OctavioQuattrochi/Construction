// Geometría de la medición sobre el plano: todo en píxeles de la imagen y se
// pasa a metros con la escala que marca el usuario (una cota conocida).
import type { PlanoAmbiente, PlanoAnalisis, PlanoDibujo, Pt, Segmento } from "./types";

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function polyArea(p: Pt[]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function polyLength(p: Pt[], cerrado: boolean) {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]);
  return cerrado && p.length > 2 ? s + dist(p[p.length - 1], p[0]) : s;
}

export function centroid(p: Pt[]): Pt {
  const n = p.length || 1;
  return [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n];
}

export function pointInPoly([x, y]: Pt, p: Pt[]) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Píxeles por metro según la cota de escala. */
export const pxPorMetro = (s: Segmento | null) => (s && s.metros > 0 ? dist(s.a, s.b) / s.metros : 0);

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Medidas de un ambiente dibujado. Si es un rectángulo, también largo y ancho. */
export function medirPoligono(p: Pt[], ppm: number) {
  const superficie = r2(polyArea(p) / ppm ** 2);
  const perimetro = r2(polyLength(p, true) / ppm);
  let largo: number | null = null;
  let ancho: number | null = null;
  if (p.length === 4) {
    const lados = [0, 1, 2, 3].map((i) => dist(p[i], p[(i + 1) % 4]));
    // Rectángulo: lados opuestos parecidos y el área ≈ producto de los lados.
    const a = (lados[0] + lados[2]) / 2;
    const b = (lados[1] + lados[3]) / 2;
    if (Math.abs(polyArea(p) - a * b) / (a * b) < 0.03) {
      largo = r2(Math.max(a, b) / ppm);
      ancho = r2(Math.min(a, b) / ppm);
    }
  }
  return { superficie, perimetro, largo, ancho };
}

/** Recalcula todo lo dibujado (al cambiar la escala o el dibujo). Lo cargado a mano no se toca. */
export function recalcular(a: PlanoAnalisis, d: PlanoDibujo): PlanoAnalisis {
  const ppm = pxPorMetro(d.escala);
  if (!ppm) return a;
  const ambientes = a.ambientes.map((x) => {
    if (!x.puntos || x.origen === "manual") return x;
    const m = medirPoligono(x.puntos, ppm);
    return { ...x, ...m, superficie: m.largo ? null : m.superficie, origen: "medido" as const };
  });
  const muros = { ...a.muros };
  if (a.muros.origen !== "manual") {
    if (d.contorno) muros.exterioresMl = r2(polyLength(d.contorno, true) / ppm);
    if (d.tabiques.length) {
      muros.interioresMl = r2(d.tabiques.reduce((s, t) => s + polyLength(t, false), 0) / ppm);
      muros.origen = "medido";
    }
  }
  return {
    ...a,
    ambientes,
    muros,
    superficieCubierta: d.contorno ? r2(polyArea(d.contorno) / ppm ** 2) : a.superficieCubierta,
  };
}

/**
 * Tabiques aproximados: cada tabique es borde de dos ambientes, así que
 * (Σ perímetros de ambientes − perímetro exterior) / 2.
 */
export function estimarTabiques(a: PlanoAnalisis): number | null {
  const ext = a.muros.exterioresMl;
  const interiores = a.ambientes.filter((x) => x.tipo !== "exterior");
  if (!ext || interiores.length < 2) return null;
  const suma = interiores.reduce(
    (s, x) => s + (x.perimetro ?? (x.largo && x.ancho ? 2 * (x.largo + x.ancho) : 0)),
    0
  );
  const v = (suma - ext) / 2;
  return v > 0 ? r2(v) : null;
}

export interface Aclaracion {
  nivel: "falta" | "aviso" | "pregunta";
  texto: string;
}

/** Puntos para aclarar que van saltando mientras se mide. */
export function aclaraciones(a: PlanoAnalisis, d: PlanoDibujo | null): Aclaracion[] {
  const out: Aclaracion[] = [];
  const nf = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
  if (d && !d.escala) out.push({ nivel: "falta", texto: "Marcá la escala: sin una cota conocida no podemos medir." });
  if (d?.escala && d.verificacion) {
    const medido = dist(d.verificacion.a, d.verificacion.b) / pxPorMetro(d.escala);
    const dif = Math.abs(medido - d.verificacion.metros) / d.verificacion.metros;
    if (dif > 0.03)
      out.push({
        nivel: "aviso",
        texto: `La segunda cota da ${nf(medido)} m en vez de ${nf(d.verificacion.metros)} m (${nf(dif * 100)}% de diferencia). Si es una foto, puede estar sacada en ángulo: conviene sacarla de frente.`,
      });
  }
  for (const x of a.ambientes) {
    if (/^Ambiente \d+$/.test(x.nombre)) out.push({ nivel: "pregunta", texto: `¿Qué es "${x.nombre}"? Ponele nombre para separar sus materiales.` });
    const sup = x.superficie ?? (x.largo && x.ancho ? x.largo * x.ancho : 0);
    if (sup > 0 && sup < 1) out.push({ nivel: "aviso", texto: `${x.nombre} mide ${nf(sup)} m². ¿Está bien marcado?` });
  }
  const pares = a.ambientes.filter((x) => x.puntos && x.puntos.length > 2);
  for (const x of pares)
    for (const y of pares)
      if (x.id < y.id && (pointInPoly(centroid(x.puntos!), y.puntos!) || pointInPoly(centroid(y.puntos!), x.puntos!)))
        out.push({ nivel: "aviso", texto: `${x.nombre} y ${y.nombre} se superponen. ¿Marcaste dos veces la misma zona?` });
  if (a.ambientes.length > 0) {
    if (!a.ambientes.some((x) => /bañ|bano|toilet/i.test(x.nombre)))
      out.push({ nivel: "pregunta", texto: "No marcaste ningún baño. ¿El plano no tiene o falta marcarlo?" });
    if (!a.ambientes.some((x) => /cocina/i.test(x.nombre)))
      out.push({ nivel: "pregunta", texto: "No marcaste la cocina. ¿Es una ampliación sin cocina o falta marcarla?" });
  }
  if (a.superficieCubierta && a.ambientes.length) {
    const locales = a.ambientes.filter((x) => x.tipo !== "exterior").reduce((s, x) => s + (x.superficie ?? (x.largo ?? 0) * (x.ancho ?? 0)), 0);
    if (locales > a.superficieCubierta * 1.02)
      out.push({ nivel: "aviso", texto: `Los ambientes (${nf(locales)} m²) suman más que el contorno (${nf(a.superficieCubierta)} m²). Revisá si alguno quedó afuera del contorno o repetido.` });
    else
      out.push({
        nivel: "pregunta",
        texto: `Los ambientes suman ${nf(locales)} m² de los ${nf(a.superficieCubierta)} m² del contorno. La diferencia son muros y lo que no marcaste (pasillos, placares). ¿Falta algún ambiente?`,
      });
  }
  if (d?.escala && !a.muros.exterioresMl) out.push({ nivel: "falta", texto: "Falta el contorno exterior (muros de afuera)." });
  if (d?.escala && !a.muros.interioresMl) out.push({ nivel: "falta", texto: "Faltan los muros interiores (tabiques)." });
  if (a.ambientes.length && a.aberturas.length === 0)
    out.push({ nivel: "falta", texto: "Cargá puertas y ventanas en el paso Medidas: se descuentan de los muros." });
  return out;
}
