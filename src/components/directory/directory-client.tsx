"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Globe, MapPin, Phone, Search, Send, Store as StoreIcon, X } from "lucide-react";
import { DIRECTORY_DATE, STORES } from "@/lib/directory/data";
import { distanceKm, zoneLabel } from "@/lib/directory/geo";
import type { Store } from "@/lib/directory/types";
import { ZonePicker } from "./zone-picker";
import { useZone } from "./use-zone";
import { cn } from "@/lib/utils";

const MAX_SELECTED = 5;
const PAGE = 24;

const CANAL: Record<string, string> = {
  tienda: "Tienda online",
  whatsapp: "Presupuesto por WhatsApp",
  precios: "Precios en su web",
};

const RUBROS = [...new Set(STORES.map((s) => s.rubro))].sort((a, b) => a.localeCompare(b, "es"));
const PROVINCIAS_CON_COMERCIOS = new Set(STORES.map((s) => s.provincia)).size;

const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

export function DirectoryClient({ prefillList, obraName }: { prefillList?: string; obraName?: string }) {
  const [zone] = useZone();
  const [rubro, setRubro] = useState("all");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [selected, setSelected] = useState<string[]>([]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    let items = STORES.filter(
      (s) =>
        (rubro === "all" || s.rubro === rubro || s.otros.includes(rubro)) &&
        (!term ||
          [s.nombre, s.localidad, s.provincia, s.rubro, ...s.otros].some((v) =>
            v.toLowerCase().includes(term)
          ))
    ).map((s) => ({ s, km: zone ? distanceKm(zone, s) : null }));
    items = zone
      ? items.sort((a, b) => a.km! - b.km!)
      : items.sort(
          (a, b) =>
            a.s.provincia.localeCompare(b.s.provincia, "es") ||
            a.s.localidad.localeCompare(b.s.localidad, "es") ||
            a.s.nombre.localeCompare(b.s.nombre, "es")
        );
    return items;
  }, [zone, rubro, q]);

  const inProvince = zone ? list.filter((x) => x.s.provincia === zone.provincia).length : 0;
  const selectedStores = selected
    .map((id) => STORES.find((s) => s.id === id))
    .filter((s): s is Store => !!s);

  function toggle(id: string) {
    setSelected((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_SELECTED ? cur : [...cur, id]
    );
  }

  return (
    <div className="relative z-10 grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0">
        <ZonePicker />

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <label className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setShown(PAGE);
              }}
              placeholder="Buscar comercio o localidad"
              aria-label="Buscar comercio o localidad"
              className="w-full rounded-full border border-ink-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-amber-500"
            />
          </label>
          <select
            value={rubro}
            onChange={(e) => {
              setRubro(e.target.value);
              setShown(PAGE);
            }}
            aria-label="Rubro"
            className="rounded-full border border-ink-200 bg-white px-4 py-2.5 text-sm"
          >
            <option value="all">Todos los rubros</option>
            {RUBROS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <p className="mt-4 text-sm text-ink-500">
          {zone ? (
            inProvince > 0 ? (
              <>
                <strong className="font-semibold text-ink-800">{inProvince}</strong> comercios en{" "}
                {zone.provincia}, ordenados por cercanía a {zoneLabel(zone)}.
              </>
            ) : (
              <>Todavía no tenemos comercios cargados en {zone.provincia}: te mostramos los más cercanos.</>
            )
          ) : (
            <>
              <strong className="font-semibold text-ink-800">{STORES.length}</strong> comercios en{" "}
              {PROVINCIAS_CON_COMERCIOS} provincias. Elegí tu zona para ver los más cercanos.
            </>
          )}
        </p>

        {list.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center text-sm text-ink-500">
            No encontramos comercios con esos filtros.
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {list.slice(0, shown).map(({ s, km }) => (
              <StoreCard
                key={s.id}
                store={s}
                km={km}
                selected={selected.includes(s.id)}
                disabled={!selected.includes(s.id) && selected.length >= MAX_SELECTED}
                onToggle={() => toggle(s.id)}
              />
            ))}
          </div>
        )}
        {list.length > shown && (
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE)}
            className="mt-6 w-full rounded-full border border-ink-200 bg-white py-3 text-sm font-medium text-ink-700 hover:border-ink-300"
          >
            Ver más comercios ({list.length - shown})
          </button>
        )}

        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-ink-100 bg-concrete-50 p-5 sm:flex-row sm:items-center">
          <StoreIcon className="h-6 w-6 shrink-0 text-amber-600" />
          <p className="flex-1 text-sm text-ink-600">
            <strong className="font-semibold text-ink-900">¿Tenés un corralón, ferretería o comercio de materiales?</strong>{" "}
            Sumalo gratis al directorio o corregí sus datos.
          </p>
          <Link
            href="/contacto"
            className="rounded-full bg-ink-900 px-4 py-2 text-center text-sm font-medium text-white hover:bg-ink-800"
          >
            Sumar mi comercio
          </Link>
        </div>
        <p className="mt-4 text-xs text-ink-400">
          Datos de fuentes públicas relevados al {fmtDate(DIRECTORY_DATE)}. Confirmá dirección, horarios, stock y
          precios con cada comercio antes de ir.
        </p>
      </div>

      <QuoteForm
        zoneText={zone ? zoneLabel(zone) : ""}
        stores={selectedStores}
        onRemove={toggle}
        prefillList={prefillList}
        obraName={obraName}
      />

      {selected.length > 0 && (
        <a
          href="#presupuesto"
          className="fixed inset-x-4 bottom-20 z-30 flex items-center justify-between rounded-full bg-ink-900 px-5 py-3 text-sm font-medium text-white shadow-elevated lg:hidden"
        >
          <span>
            {selected.length} {selected.length === 1 ? "comercio elegido" : "comercios elegidos"}
          </span>
          <span className="text-amber-400">Pedir presupuesto →</span>
        </a>
      )}
    </div>
  );
}

function StoreCard({
  store: s,
  km,
  selected,
  disabled,
  onToggle,
}: {
  store: Store;
  km: number | null;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const link = "inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:underline";
  return (
    <article
      className={cn(
        "flex flex-col rounded-2xl border bg-white p-5 shadow-soft transition-colors",
        selected ? "border-amber-400 ring-1 ring-amber-400" : "border-ink-100"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display font-semibold leading-snug text-ink-900">{s.nombre}</h3>
          <p className="mt-0.5 text-sm text-ink-500">{s.rubro}</p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          disabled={disabled}
          aria-pressed={selected}
          title={disabled ? `Podés elegir hasta ${MAX_SELECTED} comercios` : "Elegir para pedir presupuesto"}
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-40",
            selected
              ? "border-amber-500 bg-amber-500 text-ink-950"
              : "border-ink-200 text-ink-600 hover:border-amber-400"
          )}
        >
          {selected && <Check className="h-3.5 w-3.5" />}
          {selected ? "Elegido" : "Presupuesto"}
        </button>
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-sm text-ink-700">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <span>
          {s.localidad === s.provincia ? s.provincia : `${s.localidad}, ${s.provincia}`}
          {km !== null && km < 3000 && (
            <span className="text-ink-400"> · a {km < 10 ? "menos de 10" : `~${Math.round(km)}`} km</span>
          )}
          {s.direccion && <span className="block text-ink-500">{s.direccion}</span>}
        </span>
      </p>

      {(s.canal || s.otros.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {s.canal && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              {CANAL[s.canal]}
            </span>
          )}
          {s.otros.slice(0, 3).map((o) => (
            <span key={o} className="rounded-full bg-ink-50 px-2.5 py-0.5 text-xs text-ink-500">
              {o}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 pt-4">
        {s.telefono && (
          <a href={`tel:${s.telefono.replace(/[^\d+]/g, "")}`} className={link}>
            <Phone className="h-3.5 w-3.5" /> {s.telefono}
          </a>
        )}
        {s.web && (
          <a href={s.web} target="_blank" rel="noopener noreferrer nofollow" className={link}>
            <Globe className="h-3.5 w-3.5" /> Sitio web
          </a>
        )}
        {!s.web && s.ficha && (
          <a href={s.ficha} target="_blank" rel="noopener noreferrer nofollow" className={link}>
            <ExternalLink className="h-3.5 w-3.5" /> Ver ficha
          </a>
        )}
      </div>
    </article>
  );
}

function QuoteForm({
  zoneText,
  stores,
  onRemove,
  prefillList,
  obraName,
}: {
  zoneText: string;
  stores: Store[];
  onRemove: (id: string) => void;
  prefillList?: string;
  obraName?: string;
}) {
  const [state, setState] = useState<"idle" | "sending" | "ok">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!zoneText && stores.length === 0) {
      setError("Elegí tu zona o al menos un comercio de la lista.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    setState("sending");
    try {
      const res = await fetch("/api/presupuesto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          email: fd.get("email"),
          phone: fd.get("phone"),
          list: fd.get("list"),
          company: fd.get("company"),
          zona: zoneText,
          storeIds: stores.map((s) => s.id),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "No pudimos enviar tu pedido. Probá de nuevo.");
      setState("ok");
    } catch (err) {
      setState("idle");
      setError(err instanceof Error ? err.message : "No pudimos enviar tu pedido. Probá de nuevo.");
    }
  }

  const input =
    "mt-1.5 w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-amber-500";

  return (
    <aside id="presupuesto" className="scroll-mt-24">
      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft lg:sticky lg:top-24">
        <h2 className="font-display text-lg font-bold text-ink-900">Pedí presupuesto</h2>
        {state === "ok" ? (
          <div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">
            <p className="font-semibold">¡Recibimos tu pedido!</p>
            <p className="mt-1">
              El equipo de BildAp lo hace llegar a los comercios y te responden por email o teléfono.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <p className="text-sm text-ink-500">
              Mandá tu lista una sola vez y recibí precios de varios comercios
              {zoneText ? ` de ${zoneText}` : " de tu zona"}.
            </p>

            <div>
              <p className="text-sm font-medium text-ink-700">
                Comercios elegidos{" "}
                <span className="font-normal text-ink-400">
                  ({stores.length}/{MAX_SELECTED})
                </span>
              </p>
              {stores.length === 0 ? (
                <p className="mt-1.5 text-xs text-ink-400">
                  Tocá “Presupuesto” en los comercios de la lista. Si no elegís ninguno, te sugerimos los de tu zona.
                </p>
              ) : (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {stores.map((s) => (
                    <li
                      key={s.id}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 py-0.5 pl-2.5 pr-1 text-xs font-medium text-ink-800"
                    >
                      {s.nombre}
                      <button
                        type="button"
                        onClick={() => onRemove(s.id)}
                        className="rounded-full p-0.5 hover:bg-amber-500/25"
                        aria-label={`Quitar ${s.nombre}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <label className="block text-sm font-medium text-ink-700">
              ¿Qué necesitás?
              {obraName && <span className="block text-xs font-normal text-ink-400">Lista de tu obra “{obraName}”.</span>}
              <textarea
                name="list"
                required
                minLength={10}
                maxLength={6000}
                rows={7}
                defaultValue={prefillList}
                placeholder="Ej: 30 bolsas de cemento, 2.000 ladrillos huecos 12x18x33, 10 barras de hierro del 8…"
                className={input}
              />
            </label>
            <label className="block text-sm font-medium text-ink-700">
              Nombre
              <input name="name" required minLength={2} maxLength={120} autoComplete="name" className={input} />
            </label>
            <label className="block text-sm font-medium text-ink-700">
              Email
              <input name="email" type="email" required autoComplete="email" className={input} />
            </label>
            <label className="block text-sm font-medium text-ink-700">
              Teléfono <span className="font-normal text-ink-400">(opcional)</span>
              <input name="phone" maxLength={40} autoComplete="tel" className={input} />
            </label>
            <input name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={state === "sending"}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 font-semibold text-ink-950 hover:bg-amber-400 disabled:opacity-70"
            >
              <Send className="h-4 w-4" />
              {state === "sending" ? "Enviando…" : "Pedir presupuesto"}
            </button>
            <p className="text-xs text-ink-400">
              Al enviar, aceptás que compartamos tu nombre, tu contacto y tu lista con los comercios elegidos o de tu
              zona, solo para que te coticen.{" "}
              <Link href="/privacidad" className="underline">
                Privacidad
              </Link>
            </p>
          </form>
        )}
      </div>
    </aside>
  );
}
