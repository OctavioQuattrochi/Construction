// Cómputo de materiales a partir de las medidas del plano + la planilla de
// preguntas. Usa las MISMAS funciones y valores por defecto que las
// calculadoras del sitio, así los números son coherentes en todo BildAp.
import {
  calcBricks,
  calcContrapiso,
  calcFlooring,
  calcMembrane,
  calcMortar,
  calcPaint,
  calcPlaster,
  calcSkirting,
  type BudgetItem,
} from "@/lib/calculators";
import { materialLabel, materialUnit } from "@/lib/budget";
import type { PlanoAbertura, PlanoAmbiente, PlanoAnalisis, PlanoRespuestas } from "./types";

export const TODA_LA_OBRA = "Toda la obra";

export const MURO_LABEL: Record<PlanoRespuestas["muroExt"], string> = {
  hueco18: "Ladrillo hueco 12×18×33",
  hueco12: "Ladrillo hueco 8×18×33",
  comun: "Ladrillo común macizo",
  bloque19: "Bloque de hormigón 19×19×39",
  otro: "Otro sistema (no se calcula)",
};

export function defaultRespuestas(a: PlanoAnalisis): PlanoRespuestas {
  return {
    alturaMuros: a.alturaMuros ?? 2.6,
    muroExt: "hueco18",
    muroInt: "hueco12",
    revoque: "completo",
    contrapisoCm: 8,
    carpeta: true,
    revestBanio: "2",
    pintura: true,
    zocalos: true,
    techo: "nose",
    dudas: "",
  };
}

export const areaDe = (a: PlanoAmbiente) =>
  a.superficie ?? (a.largo && a.ancho ? Math.round(a.largo * a.ancho * 100) / 100 : 0);

const perimetroDe = (a: PlanoAmbiente) =>
  a.perimetro ? a.perimetro : a.largo && a.ancho ? 2 * (a.largo + a.ancho) : areaDe(a) > 0 ? 4 * Math.sqrt(areaDe(a)) : 0;

const supAbertura = (b: PlanoAbertura) => (b.ancho ?? 0) * (b.alto ?? 0) * b.cantidad;
const esPuerta = (b: PlanoAbertura) => b.tipo !== "ventana";
const esBanio = (a: PlanoAmbiente) => a.tipo === "humedo" && /bañ|ban[oi]|toilet/i.test(a.nombre);
const delAmbiente = (b: PlanoAbertura, a: PlanoAmbiente) =>
  b.ambiente.trim().toLowerCase() === a.nombre.trim().toLowerCase();

const n2 = (n: number) =>
  new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);

export interface EstItem {
  key: string;
  label: string;
  qty: number;
  unit?: string;
  ambiente: string;
}
export interface Estimado {
  grupos: { ambiente: string; items: EstItem[] }[];
  desglose: { titulo: string; detalle: string }[];
  faltantes: string[];
  superficiePisos: number;
}

const DISCRETAS = new Set(["u", "bolsa", "balde", "rollo", "placa", "perfil", "barra"]);

export function estimar(a: PlanoAnalisis, r: PlanoRespuestas): Estimado {
  const acc = new Map<string, EstItem>();
  const add = (budget: BudgetItem[] | undefined, ambiente: string, label?: (key: string) => string | undefined) => {
    for (const b of budget ?? []) {
      if (!(b.qty > 0)) continue;
      const lab = label?.(b.key) ?? materialLabel(b.key);
      const id = `${ambiente}|${b.key}|${lab}`;
      const prev = acc.get(id);
      if (prev) prev.qty += b.qty;
      else acc.set(id, { key: b.key, label: lab, qty: b.qty, unit: materialUnit(b.key), ambiente });
    }
  };
  const desglose: Estimado["desglose"] = [];
  const faltantes: string[] = [];
  const h = r.alturaMuros > 0 ? r.alturaMuros : 0;

  // --- Muros
  const ext = a.muros.exterioresMl ?? 0;
  const int = a.muros.interioresMl ?? 0;
  const abExt = a.aberturas.filter((b) => b.ubicacion === "exterior").reduce((s, b) => s + supAbertura(b), 0);
  const abInt = a.aberturas.filter((b) => b.ubicacion === "interior").reduce((s, b) => s + supAbertura(b), 0);
  const muroExt = Math.max(0, ext * h - abExt);
  const muroInt = Math.max(0, int * h - abInt);
  if (!ext) faltantes.push("Metros de muros exteriores");
  if (!int) faltantes.push("Metros de muros interiores");
  if (!h) faltantes.push("Altura de muros");

  if (ext && h && r.muroExt !== "otro") {
    add(calcBricks({ length: ext, height: h, openings: abExt, type: r.muroExt, waste: 5 }).budget, TODA_LA_OBRA);
    desglose.push({
      titulo: "Muros exteriores",
      detalle: `${n2(ext)} m × ${n2(h)} m − ${n2(abExt)} m² de aberturas = ${n2(muroExt)} m² · ${MURO_LABEL[r.muroExt]}, 5% de desperdicio`,
    });
  }
  if (int && h && r.muroInt !== "otro") {
    add(calcBricks({ length: int, height: h, openings: abInt, type: r.muroInt, waste: 5 }).budget, TODA_LA_OBRA);
    desglose.push({
      titulo: "Muros interiores",
      detalle: `${n2(int)} m × ${n2(h)} m − ${n2(abInt)} m² de aberturas = ${n2(muroInt)} m² · ${MURO_LABEL[r.muroInt]}, 5% de desperdicio`,
    });
  }

  // --- Revestimiento de baños (antes de revoque fino y pintura)
  const altoRev = r.revestBanio === "no" ? 0 : r.revestBanio === "techo" ? h : Number(r.revestBanio);
  let revTotal = 0;
  if (altoRev > 0) {
    for (const amb of a.ambientes.filter(esBanio)) {
      const puertas = a.aberturas.filter((b) => esPuerta(b) && delAmbiente(b, amb));
      const desc = puertas.reduce((s, b) => s + (b.ancho ?? 0) * Math.min(b.alto ?? 0, altoRev) * b.cantidad, 0);
      const sup = Math.max(0, perimetroDe(amb) * altoRev - desc);
      if (!sup) continue;
      revTotal += sup;
      add(
        calcFlooring({ length: sup, width: 1, pieceW: 60, pieceH: 60, perBox: 3, waste: 10 }).budget,
        amb.nombre,
        (k) => (k === "ceramico" ? "Revestimiento cerámico (paredes)" : k === "adhesivo" ? "Adhesivo para revestimiento (bolsa 30 kg)" : undefined)
      );
      desglose.push({
        titulo: `Revestimiento · ${amb.nombre}`,
        detalle: `${n2(perimetroDe(amb))} m de perímetro × ${n2(altoRev)} m − puertas = ${n2(sup)} m² + 10%`,
      });
    }
  }

  // --- Revoques: cara interior de muros exteriores + dos caras de tabiques + cara exterior
  const caraInterior = muroInt * 2 + muroExt;
  const revoque = caraInterior + muroExt;
  if (revoque > 0 && r.revoque !== "ninguno") {
    add(calcPlaster({ area: revoque, type: r.revoque, waste: 10 }).budget, TODA_LA_OBRA);
    desglose.push({
      titulo: "Revoques",
      detalle: `${n2(revoque)} m² (tabiques de los dos lados + muros exteriores de los dos lados) · ${r.revoque === "monocapa" ? "monocapa" : "grueso + fino"}, 10% de desperdicio`,
    });
  }

  // --- Pisos por ambiente
  const conPiso = a.ambientes.filter((x) => x.piso && areaDe(x) > 0);
  const sinMedida = a.ambientes.filter((x) => x.piso && !areaDe(x));
  for (const amb of sinMedida) faltantes.push(`Medidas de ${amb.nombre}`);
  let pisos = 0;
  for (const amb of conPiso) {
    const sup = areaDe(amb);
    pisos += sup;
    add(calcFlooring({ length: sup, width: 1, pieceW: 60, pieceH: 60, perBox: 3, waste: 10 }).budget, amb.nombre, (k) =>
      k === "ceramico" ? "Piso cerámico / porcelanato" : undefined
    );
  }
  if (pisos > 0) {
    desglose.push({ titulo: "Pisos", detalle: `${n2(pisos)} m² en ${conPiso.length} ambiente(s) + 10% de desperdicio` });
    add(calcContrapiso({ area: pisos, thickness: r.contrapisoCm, waste: 8 }).budget, TODA_LA_OBRA);
    desglose.push({ titulo: "Contrapiso", detalle: `${n2(pisos)} m² × ${n2(r.contrapisoCm)} cm, 8% de desperdicio` });
    if (r.carpeta) {
      add(calcMortar({ area: pisos, use: "carpeta", waste: 10 }).budget, TODA_LA_OBRA);
      desglose.push({ titulo: "Carpeta", detalle: `${n2(pisos)} m² × 3 cm, 10% de desperdicio` });
    }
  }

  // --- Zócalos: ambientes secos con piso, descontando puertas
  if (r.zocalos) {
    let ml = 0;
    let puertas = 0;
    for (const amb of conPiso.filter((x) => x.tipo === "seco")) {
      ml += perimetroDe(amb);
      puertas += a.aberturas.filter((b) => esPuerta(b) && delAmbiente(b, amb)).reduce((s, b) => s + (b.ancho ?? 0) * b.cantidad, 0);
    }
    if (ml > 0) {
      add(calcSkirting({ perimeter: ml, openings: puertas, pieceLength: 2.4, waste: 8 }).budget, TODA_LA_OBRA);
      desglose.push({ titulo: "Zócalos", detalle: `${n2(ml)} m de perímetro − ${n2(puertas)} m de puertas, piezas de 2,40 m, 8% de desperdicio` });
    }
  }

  // --- Pintura interior: muros interiores (sin revestimiento) + cielorrasos
  if (r.pintura) {
    const cielorrasos = a.ambientes.filter((x) => x.tipo !== "exterior").reduce((s, x) => s + areaDe(x), 0);
    const sup = Math.max(0, caraInterior - revTotal) + cielorrasos;
    if (sup > 0) {
      add(calcPaint({ area: sup, openings: 0, coats: 2, yield: 10, waste: 5 }).budget, TODA_LA_OBRA, (k) =>
        k === "pintura" ? "Pintura látex interior (balde 20 L)" : undefined
      );
      desglose.push({ titulo: "Pintura interior", detalle: `${n2(sup)} m² (paredes + cielorrasos) · 2 manos, 10 m²/L, 5% de desperdicio` });
    }
  }

  // --- Techo
  if (r.techo === "losa") {
    const sup = a.superficieCubierta ?? a.ambientes.filter((x) => x.tipo !== "exterior").reduce((s, x) => s + areaDe(x), 0);
    if (sup > 0) {
      add(calcMembrane({ length: sup, width: 1, overlap: 12 }).budget, TODA_LA_OBRA);
      desglose.push({ titulo: "Membrana", detalle: `${n2(sup)} m² de techo + 12% de solape (la losa y su hierro requieren cálculo estructural)` });
    }
  }

  // Agrupa por ambiente ("Toda la obra" primero) y redondea como se compra.
  const items = [...acc.values()].map((i) => ({
    ...i,
    qty: i.unit && DISCRETAS.has(i.unit) ? Math.ceil(i.qty) : Math.ceil(i.qty * 100) / 100,
  }));
  const orden = [TODA_LA_OBRA, ...a.ambientes.map((x) => x.nombre)];
  const grupos = orden
    .filter((amb, i) => orden.indexOf(amb) === i)
    .map((amb) => ({ ambiente: amb, items: items.filter((i) => i.ambiente === amb) }))
    .filter((g) => g.items.length > 0);

  return { grupos, desglose, faltantes, superficiePisos: Math.round(pisos * 100) / 100 };
}

/** Texto para el libro de obra: medidas usadas + respuestas de la planilla. */
export function resumenTexto(a: PlanoAnalisis, r: PlanoRespuestas): string {
  const L: string[] = ["Estimado orientativo medido sobre el plano en BildAp. Revisar con el profesional."];
  if (a.superficieCubierta) L.push("", `Superficie del contorno: ${n2(a.superficieCubierta)} m²`);
  L.push("", "Ambientes:");
  for (const x of a.ambientes) {
    const med = x.largo && x.ancho ? `${n2(x.largo)} × ${n2(x.ancho)} m` : "";
    L.push(`- ${x.nombre}: ${med}${med ? " · " : ""}${n2(areaDe(x))} m²${x.origen === "estimado" ? " (estimado)" : ""}`);
  }
  L.push(
    "",
    `Muros: exteriores ${n2(a.muros.exterioresMl ?? 0)} m · interiores ${n2(a.muros.interioresMl ?? 0)} m · altura ${n2(r.alturaMuros)} m`,
    `Sistema: exterior ${MURO_LABEL[r.muroExt]} · interior ${MURO_LABEL[r.muroInt]}`,
    `Revoque: ${r.revoque} · contrapiso ${n2(r.contrapisoCm)} cm${r.carpeta ? " + carpeta" : ""} · revestimiento de baños: ${r.revestBanio === "no" ? "no" : r.revestBanio === "techo" ? "hasta el techo" : `${r.revestBanio} m`} · techo: ${r.techo === "nose" ? "a definir" : r.techo}`
  );
  if (r.dudas.trim()) L.push("", `Dudas y decisiones pendientes: ${r.dudas.trim()}`);
  return L.join("\n").slice(0, 8000);
}
