"use client";

import { useState } from "react";
import { LocateFixed, Loader2, MapPin, X } from "lucide-react";
import { PROVINCIAS } from "@/lib/directory/data";
import { localidadesDe, zoneFromCoords, zoneFromPlace, zoneLabel } from "@/lib/directory/geo";
import { useZone } from "./use-zone";
import { cn } from "@/lib/utils";

/** Zona de la persona: por ubicación (con permiso) o elegida a mano, en cualquier provincia. */
export function ZonePicker({ className }: { className?: string }) {
  const [zone, setZone] = useZone();
  const [editing, setEditing] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prov, setProv] = useState("");
  const [loc, setLoc] = useState("");

  function locate() {
    setError(null);
    if (!("geolocation" in navigator)) {
      setError("Tu navegador no permite usar la ubicación. Elegí tu zona a mano.");
      setEditing(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const z = await zoneFromCoords(pos.coords.latitude, pos.coords.longitude);
        setZone(z);
        setLocating(false);
        setEditing(false);
      },
      (err) => {
        setLocating(false);
        setEditing(true);
        setError(
          err.code === err.PERMISSION_DENIED
            ? "No diste permiso de ubicación. Elegí tu zona a mano."
            : "No pudimos obtener tu ubicación. Elegí tu zona a mano."
        );
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 }
    );
  }

  function startEdit() {
    setProv(zone?.provincia ?? "");
    setLoc(zone?.source === "manual" ? (zone.localidad ?? "") : "");
    setEditing(true);
  }

  function apply() {
    const z = prov ? zoneFromPlace(prov, loc || undefined) : null;
    if (z) setZone(z);
    setEditing(false);
    setError(null);
  }

  const btn =
    "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors";

  return (
    <div className={cn("relative z-10 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft", className)}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
          <MapPin className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-400">Tu zona</p>
          <p className="truncate font-display font-semibold text-ink-900">
            {zone ? zoneLabel(zone) : "Elegí tu zona para ver lo que tenés cerca"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={locate}
            disabled={locating}
            className={cn(btn, "border-amber-500 bg-amber-500 text-ink-950 hover:bg-amber-400 disabled:opacity-70")}
          >
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
            {locating ? "Ubicando…" : "Usar mi ubicación"}
          </button>
          <button
            type="button"
            onClick={() => (editing ? setEditing(false) : startEdit())}
            className={cn(btn, "border-ink-200 text-ink-700 hover:border-ink-300")}
          >
            {zone ? "Ver otra zona" : "Elegir a mano"}
          </button>
          {zone && !editing && (
            <button
              type="button"
              onClick={() => setZone(null)}
              className="rounded-full p-2 text-ink-400 hover:bg-ink-50 hover:text-ink-700"
              aria-label="Quitar zona"
              title="Quitar zona"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {editing && (
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-ink-100 pt-4">
          <label className="min-w-[10rem] flex-1 text-sm font-medium text-ink-700">
            Provincia
            <select
              value={prov}
              onChange={(e) => {
                setProv(e.target.value);
                setLoc("");
              }}
              className="mt-1.5 w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">Elegí una provincia</option>
              {PROVINCIAS.map((p) => (
                <option key={p.nombre} value={p.nombre}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-[10rem] flex-1 text-sm font-medium text-ink-700">
            Localidad
            <select
              value={loc}
              onChange={(e) => setLoc(e.target.value)}
              disabled={!prov}
              className="mt-1.5 w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
            >
              <option value="">Toda la provincia</option>
              {prov &&
                localidadesDe(prov).map((l) => (
                  <option key={l.nombre} value={l.nombre}>
                    {l.nombre}
                  </option>
                ))}
            </select>
          </label>
          <button
            type="button"
            onClick={apply}
            disabled={!prov}
            className={cn(btn, "border-ink-900 bg-ink-900 text-white hover:bg-ink-800 disabled:opacity-50")}
          >
            Listo
          </button>
        </div>
      )}

      <p className="mt-3 text-xs text-ink-400">
        Tu ubicación se usa solo para estimar tu zona. No guardamos la posición exacta y la zona queda en este dispositivo.
      </p>
    </div>
  );
}
