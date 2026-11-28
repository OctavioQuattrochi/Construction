import { PROVINCIAS, STORES } from "./data";
import type { Zone } from "./types";

type Point = { lat: number; lon: number };

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** ~1 km de precisión: nunca usamos ni guardamos la posición exacta. */
const round2 = (n: number) => Math.round(n * 100) / 100;

export function distanceKm(a: Point, b: Point): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Nombre de provincia de Georef → nombre usado en el directorio. */
export function matchProvincia(name: string): string | null {
  const n = norm(name);
  if (!n) return null;
  if (n.startsWith("ciudad autonoma")) return "CABA";
  return PROVINCIAS.find((p) => n.startsWith(norm(p.nombre)))?.nombre ?? null;
}

function nearestProvincia(p: Point): string {
  return PROVINCIAS.reduce((best, x) =>
    distanceKm(p, x) < distanceKm(p, best) ? x : best
  ).nombre;
}

/** Localidades con comercios cargados en una provincia. */
export function localidadesDe(provincia: string): { nombre: string; lat: number; lon: number }[] {
  const map = new Map<string, { nombre: string; lat: number; lon: number }>();
  for (const s of STORES)
    if (s.provincia === provincia && !map.has(s.localidad))
      map.set(s.localidad, { nombre: s.localidad, lat: s.lat, lon: s.lon });
  return [...map.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function zoneFromPlace(provincia: string, localidad?: string): Zone | null {
  const loc = localidad ? localidadesDe(provincia).find((l) => l.nombre === localidad) : undefined;
  const prov = PROVINCIAS.find((p) => p.nombre === provincia);
  const at = loc ?? prov;
  if (!at) return null;
  return { provincia, localidad: loc?.nombre, lat: at.lat, lon: at.lon, source: "manual" };
}

/** Coordenadas del navegador → zona (provincia y municipio) vía Georef (datos.gob.ar). */
export async function zoneFromCoords(lat: number, lon: number): Promise<Zone> {
  const p = { lat: round2(lat), lon: round2(lon) };
  try {
    const res = await fetch(
      `https://apis.datos.gob.ar/georef/api/ubicacion?lat=${p.lat}&lon=${p.lon}`,
      { signal: AbortSignal.timeout(6000) }
    );
    const j = await res.json();
    const u = j?.ubicacion ?? {};
    const provincia = matchProvincia(u.provincia?.nombre ?? "");
    if (provincia) {
      const localidad: string | undefined = u.municipio?.nombre || u.departamento?.nombre || undefined;
      return { provincia, localidad, ...p, source: "gps" };
    }
  } catch {
    /* sin red o fuera de Argentina: se estima por cercanía */
  }
  return { provincia: nearestProvincia(p), ...p, source: "gps" };
}

export function zoneLabel(z: Zone): string {
  return z.localidad && z.localidad !== z.provincia ? `${z.localidad}, ${z.provincia}` : z.provincia;
}

/**
 * ¿Un proveedor del comparador vende en esta provincia? Los "Nacional" venden
 * en todo el país; el resto (hoy todos de Córdoba) solo en su provincia.
 */
const REGION_PROVINCIA: Record<string, string> = { "Río Cuarto": "Córdoba" };
export function providerServes(region: string, provincia: string): boolean {
  if (region === "Nacional") return true;
  return (REGION_PROVINCIA[region] ?? region) === provincia;
}
