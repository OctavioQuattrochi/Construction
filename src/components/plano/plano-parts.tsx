"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, Info, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  AberturaTipo,
  AmbienteTipo,
  Origen,
  PlanoAbertura,
  PlanoAmbiente,
  PlanoAnalisis,
  PlanoRespuestas,
} from "@/lib/plano/types";
import { MURO_LABEL, areaDe, type Estimado } from "@/lib/plano/estimate";

// ------------------------------------------------------------------ básicos
const parseNum = (t: string) => {
  const n = parseFloat(t.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const fmt = (n: number | null) => (n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","));
export const nf = (n: number, d = 2) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: d }).format(n);

export const fieldCls =
  "w-full rounded-lg border border-ink-200 bg-white px-2.5 py-2 text-sm text-ink-900 placeholder:text-ink-300 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20";

/** Campo numérico que acepta coma decimal. Ámbar si el valor es estimado. */
export function NumField({
  value,
  onChange,
  estimado,
  label,
  suffix,
  className,
  mobileLabel,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  estimado?: boolean;
  label: string;
  suffix?: string;
  className?: string;
  mobileLabel?: boolean; // etiqueta visible solo en celular (en escritorio hay encabezados)
}) {
  const [s, setS] = useState(fmt(value));
  useEffect(() => {
    if (parseNum(s) !== value) setS(fmt(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <label className={cn("relative block", className)}>
      <span className={mobileLabel ? "mb-1 block text-[11px] font-medium text-ink-400 md:sr-only" : "sr-only"}>{label}</span>
      <span className="relative block">
      <input
        inputMode="decimal"
        aria-label={label}
        value={s}
        placeholder="—"
        onChange={(e) => {
          setS(e.target.value);
          onChange(parseNum(e.target.value));
        }}
        className={cn(fieldCls, suffix && "pr-8", estimado && "border-amber-300 bg-amber-50")}
      />
      {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-400">{suffix}</span>}
      </span>
    </label>
  );
}

export function Chips<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
            value === o.value
              ? "border-amber-500 bg-amber-500 font-semibold text-ink-950"
              : "border-ink-200 bg-white text-ink-700 hover:border-amber-400"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const SI_NO = [
  { value: "si" as const, label: "Sí" },
  { value: "no" as const, label: "No" },
];

function Pregunta({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-ink-100 py-4 last:border-0">
      <p className="font-medium text-ink-900">{titulo}</p>
      {ayuda && <p className="mt-0.5 text-xs text-ink-500">{ayuda}</p>}
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold text-ink-900">{title}</h3>
        {right}
      </div>
      {children}
    </div>
  );
}

const TIPOS: { value: AmbienteTipo; label: string }[] = [
  { value: "seco", label: "Seco" },
  { value: "humedo", label: "Húmedo" },
  { value: "exterior", label: "Exterior" },
];
const ABERTURAS: { value: AberturaTipo; label: string }[] = [
  { value: "puerta", label: "Puerta" },
  { value: "ventana", label: "Ventana" },
  { value: "puerta_ventana", label: "Puerta ventana" },
  { value: "porton", label: "Portón" },
];

// ------------------------------------------------------------------ paso 1
export function MedidasStep({ a, onChange }: { a: PlanoAnalisis; onChange: (a: PlanoAnalisis) => void }) {
  const confirmar = (_o: Origen): Origen => "manual";
  const setAmb = (id: string, patch: Partial<PlanoAmbiente>) =>
    onChange({
      ...a,
      ambientes: a.ambientes.map((x) => {
        if (x.id !== id) return x;
        // Al escribir una medida a mano queda fija (la escala ya no la recalcula).
        const medida = "largo" in patch || "ancho" in patch || "superficie" in patch;
        return { ...x, ...patch, ...(medida ? { origen: confirmar(x.origen), perimetro: null } : {}) };
      }),
    });
  const setAb = (id: string, patch: Partial<PlanoAbertura>) =>
    onChange({
      ...a,
      aberturas: a.aberturas.map((x) => (x.id === id ? { ...x, ...patch, origen: confirmar(x.origen) } : x)),
    });
  const setMuros = (patch: Partial<PlanoAnalisis["muros"]>) =>
    onChange({ ...a, muros: { ...a.muros, ...patch, origen: confirmar(a.muros.origen) } });
  const nuevoId = (p: string) => `${p}${Date.now().toString(36)}`;
  const estM = a.muros.origen === "estimado";

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Revisá las medidas contra las cotas de tu plano y corregí lo que haga falta: lo que escribas a mano queda fijo.
          Los campos en <span className="rounded bg-amber-100 px-1 font-medium">ámbar</span> son estimados.
        </span>
      </p>

      <Card
        title="Ambientes"
        right={
          <button
            type="button"
            onClick={() =>
              onChange({
                ...a,
                ambientes: [
                  ...a.ambientes,
                  { id: nuevoId("a"), nombre: "Nuevo ambiente", tipo: "seco", largo: null, ancho: null, superficie: null, origen: "manual", nota: "", piso: true },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:underline"
          >
            <Plus className="h-4 w-4" /> Agregar ambiente
          </button>
        }
      >
        <div className="hidden grid-cols-[1.6fr_1.1fr_.8fr_.8fr_.9fr_auto_auto] gap-2 px-1 pb-2 text-xs font-medium uppercase tracking-wide text-ink-400 md:grid">
          <span>Ambiente</span>
          <span>Tipo</span>
          <span>Largo</span>
          <span>Ancho</span>
          <span>Superficie</span>
          <span>Piso</span>
          <span />
        </div>
        <ul className="space-y-3 md:space-y-2">
          {a.ambientes.map((x) => {
            const est = x.origen === "estimado";
            return (
              <li key={x.id} className="rounded-2xl border border-ink-100 p-3 md:rounded-none md:border-0 md:p-0">
                <div className="grid grid-cols-2 gap-2 md:grid-cols-[1.6fr_1.1fr_.8fr_.8fr_.9fr_auto_auto] md:items-center">
                  <input
                    aria-label="Nombre del ambiente"
                    value={x.nombre}
                    onChange={(e) => setAmb(x.id, { nombre: e.target.value.slice(0, 60) })}
                    className={cn(fieldCls, "col-span-2 font-medium md:col-span-1")}
                  />
                  <select
                    aria-label="Tipo de ambiente"
                    value={x.tipo}
                    onChange={(e) => setAmb(x.id, { tipo: e.target.value as AmbienteTipo })}
                    className={cn(fieldCls, "col-span-2 md:col-span-1")}
                  >
                    {TIPOS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <NumField mobileLabel label="Largo" suffix="m" value={x.largo} estimado={est} onChange={(n) => setAmb(x.id, { largo: n, superficie: null })} />
                  <NumField mobileLabel label="Ancho" suffix="m" value={x.ancho} estimado={est} onChange={(n) => setAmb(x.id, { ancho: n, superficie: null })} />
                  <NumField mobileLabel label="Superficie" suffix="m²" value={areaDe(x) || null} estimado={est} onChange={(n) => setAmb(x.id, { superficie: n })} />
                  <label className="flex items-center gap-2 text-sm text-ink-600 md:justify-center">
                    <input
                      type="checkbox"
                      checked={x.piso}
                      onChange={(e) => setAmb(x.id, { piso: e.target.checked })}
                      className="h-4 w-4 accent-amber-500"
                    />
                    <span className="md:sr-only">Lleva piso</span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Quitar ${x.nombre}`}
                    onClick={() => onChange({ ...a, ambientes: a.ambientes.filter((y) => y.id !== x.id) })}
                    className="justify-self-end rounded-lg p-2 text-ink-300 hover:bg-red-50 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {x.nota && <p className="mt-1 px-1 text-xs text-ink-500">{x.nota}</p>}
              </li>
            );
          })}
        </ul>
        {a.ambientes.length === 0 && <p className="text-sm text-ink-500">No detectamos ambientes. Agregalos a mano.</p>}
        <p className="mt-4 text-sm text-ink-500">
          Total: <strong className="text-ink-900">{nf(a.ambientes.reduce((s, x) => s + areaDe(x), 0))} m²</strong> de locales
          {a.superficieCubierta ? ` · contorno de la casa: ${nf(a.superficieCubierta)} m²` : ""}
        </p>
      </Card>

      <Card title="Muros">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["exterioresMl", "Muros exteriores", "m"],
              ["interioresMl", "Muros interiores (tabiques)", "m"],
              ["espesorExtCm", "Espesor exterior", "cm"],
              ["espesorIntCm", "Espesor interior", "cm"],
            ] as const
          ).map(([k, label, suf]) => (
            <div key={k}>
              <p className="mb-1.5 text-sm font-medium text-ink-700">{label}</p>
              <NumField label={label} suffix={suf} value={a.muros[k]} estimado={estM} onChange={(n) => setMuros({ [k]: n })} />
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-500">
          Metros lineales en planta, sin contar dos veces el mismo muro. {a.muros.nota}
        </p>
      </Card>

      <Card
        title="Puertas y ventanas"
        right={
          <button
            type="button"
            onClick={() =>
              onChange({
                ...a,
                aberturas: [
                  ...a.aberturas,
                  { id: nuevoId("b"), tipo: "ventana", codigo: "", ancho: null, alto: null, cantidad: 1, ubicacion: "exterior", ambiente: "", origen: "manual" },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:underline"
          >
            <Plus className="h-4 w-4" /> Agregar abertura
          </button>
        }
      >
        {a.aberturas.length > 0 && (
          <div className="hidden grid-cols-[1fr_.6fr_.7fr_.7fr_.5fr_.9fr_1.2fr_auto] gap-2 px-1 pb-2 text-xs font-medium uppercase tracking-wide text-ink-400 md:grid">
            <span>Tipo</span>
            <span>Código</span>
            <span>Ancho</span>
            <span>Alto</span>
            <span>Cant.</span>
            <span>Ubicación</span>
            <span>Ambiente</span>
            <span className="w-8" />
          </div>
        )}
        <ul className="space-y-3 md:space-y-2">
          {a.aberturas.map((b) => {
            const est = b.origen === "estimado";
            return (
              <li key={b.id} className="grid grid-cols-2 gap-2 rounded-2xl border border-ink-100 p-3 md:grid-cols-[1fr_.6fr_.7fr_.7fr_.5fr_.9fr_1.2fr_auto] md:items-center md:rounded-none md:border-0 md:p-0">
                <select aria-label="Tipo de abertura" value={b.tipo} onChange={(e) => setAb(b.id, { tipo: e.target.value as AberturaTipo })} className={fieldCls}>
                  {ABERTURAS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input aria-label="Código" placeholder="Código" value={b.codigo} onChange={(e) => setAb(b.id, { codigo: e.target.value.slice(0, 20) })} className={fieldCls} />
                <NumField mobileLabel label="Ancho" suffix="m" value={b.ancho} estimado={est} onChange={(n) => setAb(b.id, { ancho: n })} />
                <NumField mobileLabel label="Alto" suffix="m" value={b.alto} estimado={est} onChange={(n) => setAb(b.id, { alto: n })} />
                <NumField mobileLabel label="Cantidad" value={b.cantidad} onChange={(n) => setAb(b.id, { cantidad: Math.max(1, Math.round(n ?? 1)) })} />
                <select aria-label="Ubicación" value={b.ubicacion} onChange={(e) => setAb(b.id, { ubicacion: e.target.value as PlanoAbertura["ubicacion"] })} className={fieldCls}>
                  <option value="exterior">Muro exterior</option>
                  <option value="interior">Muro interior</option>
                </select>
                <select aria-label="Ambiente" value={b.ambiente} onChange={(e) => setAb(b.id, { ambiente: e.target.value })} className={cn(fieldCls, "col-span-2 md:col-span-1")}>
                  <option value="">Sin ambiente</option>
                  {a.ambientes.map((x) => (
                    <option key={x.id} value={x.nombre}>
                      {x.nombre}
                    </option>
                  ))}
                  {b.ambiente && !a.ambientes.some((x) => x.nombre === b.ambiente) && <option value={b.ambiente}>{b.ambiente}</option>}
                </select>
                <button
                  type="button"
                  aria-label="Quitar abertura"
                  onClick={() => onChange({ ...a, aberturas: a.aberturas.filter((y) => y.id !== b.id) })}
                  className="col-span-2 justify-self-end rounded-lg p-2 text-ink-300 hover:bg-red-50 hover:text-red-500 md:col-span-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
        {a.aberturas.length === 0 && <p className="text-sm text-ink-500">No detectamos aberturas. Agregalas para descontarlas de los muros.</p>}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ paso 2
export function PreguntasStep({
  a,
  r,
  onChange,
}: {
  a: PlanoAnalisis;
  r: PlanoRespuestas;
  onChange: (r: PlanoRespuestas) => void;
}) {
  const set = (patch: Partial<PlanoRespuestas>) => onChange({ ...r, ...patch });
  const muros = (Object.keys(MURO_LABEL) as PlanoRespuestas["muroExt"][]).map((v) => ({ value: v, label: MURO_LABEL[v] }));
  const yn = (b: boolean) => (b ? "si" : "no");

  return (
    <div className="space-y-6">
      <Card title="Decisiones de obra">
        <p className="-mt-2 mb-2 text-sm text-ink-500">Cambian el cálculo. Si todavía no lo decidiste, dejá lo marcado y ajustalo después.</p>
        <Pregunta titulo="Altura de los muros" ayuda={a.alturaMuros ? "Tomada del plano." : "El plano no la indica: si no la sabés, dejá 2,60 m."}>
          <NumField label="Altura de muros" suffix="m" value={r.alturaMuros} className="max-w-[10rem]" onChange={(n) => set({ alturaMuros: n ?? 0 })} />
        </Pregunta>
        <Pregunta titulo="¿Con qué se hacen los muros exteriores?">
          <Chips value={r.muroExt} options={muros} onChange={(v) => set({ muroExt: v })} />
        </Pregunta>
        <Pregunta titulo="¿Y los tabiques interiores?">
          <Chips value={r.muroInt} options={muros} onChange={(v) => set({ muroInt: v })} />
        </Pregunta>
        <Pregunta titulo="Revoque">
          <Chips
            value={r.revoque}
            options={[
              { value: "completo", label: "Grueso + fino" },
              { value: "monocapa", label: "Monocapa" },
              { value: "ninguno", label: "Sin revoque (ladrillo visto)" },
            ]}
            onChange={(v) => set({ revoque: v })}
          />
        </Pregunta>
        <Pregunta titulo="Contrapiso y carpeta" ayuda="Espesor del contrapiso bajo los pisos.">
          <div className="flex flex-wrap items-center gap-4">
            <NumField label="Espesor de contrapiso" suffix="cm" value={r.contrapisoCm} className="w-32" onChange={(n) => set({ contrapisoCm: n ?? 0 })} />
            <label className="flex items-center gap-2 text-sm text-ink-700">
              <input type="checkbox" checked={r.carpeta} onChange={(e) => set({ carpeta: e.target.checked })} className="h-4 w-4 accent-amber-500" />
              Lleva carpeta
            </label>
          </div>
        </Pregunta>
        <Pregunta titulo="Revestimiento en los baños">
          <Chips
            value={r.revestBanio}
            options={[
              { value: "no", label: "Sin revestimiento" },
              { value: "1.2", label: "Hasta 1,20 m" },
              { value: "2", label: "Hasta 2,00 m" },
              { value: "techo", label: "Hasta el techo" },
            ]}
            onChange={(v) => set({ revestBanio: v })}
          />
        </Pregunta>
        <Pregunta titulo="¿Zócalos en los ambientes secos?">
          <Chips value={yn(r.zocalos)} options={SI_NO} onChange={(v) => set({ zocalos: v === "si" })} />
        </Pregunta>
        <Pregunta titulo="¿Pintura interior (paredes y cielorrasos)?">
          <Chips value={yn(r.pintura)} options={SI_NO} onChange={(v) => set({ pintura: v === "si" })} />
        </Pregunta>
        <Pregunta titulo="¿Qué techo lleva?" ayuda="Con losa sumamos la membrana; la losa en sí requiere cálculo estructural.">
          <Chips
            value={r.techo}
            options={[
              { value: "losa", label: "Losa" },
              { value: "chapa", label: "Chapa" },
              { value: "nose", label: "Todavía no sé" },
            ]}
            onChange={(v) => set({ techo: v })}
          />
        </Pregunta>
      </Card>

      <Card title="¿Qué querés decidir o qué dudas tenés?">
        <textarea
          aria-label="Dudas y decisiones pendientes"
          rows={3}
          value={r.dudas}
          onChange={(e) => set({ dudas: e.target.value.slice(0, 1500) })}
          placeholder="Ej.: no sé si conviene porcelanato o cerámico en el living; queremos dejar preparado para una planta alta…"
          className={fieldCls}
        />
        <p className="mt-2 text-xs text-ink-500">Queda anotado en el libro de obra, para charlarlo con tu profesional.</p>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ paso 3
const PLURAL: Record<string, string> = { bolsa: "bolsas", balde: "baldes", rollo: "rollos", placa: "placas", perfil: "perfiles", barra: "barras" };
const unidad = (u: string | undefined, qty: number) => (u && qty !== 1 ? PLURAL[u] ?? u : u ?? "");

export function EstimadoView({ e, r, onFix }: { e: Estimado; r: PlanoRespuestas; onFix: () => void }) {
  const [verCalculo, setVerCalculo] = useState(false);
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-ink-700">
        <p className="font-semibold text-ink-900">Es un estimado orientativo</p>
        <p className="mt-1">
          Sale de las medidas que revisaste y de tus respuestas, con las mismas fórmulas de nuestras calculadoras. No
          reemplaza el cómputo de un profesional: antes de comprar, ajustá las cantidades con quien dirige la obra.
        </p>
      </div>

      {e.faltantes.length > 0 && (
        <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">
            Para completar el cálculo falta: <strong>{e.faltantes.join(", ")}</strong>.
          </p>
          <button type="button" onClick={onFix} className="font-semibold underline">
            Completar medidas
          </button>
        </div>
      )}

      {e.grupos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 p-8 text-center text-ink-500">
          Todavía no hay datos suficientes para calcular materiales.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {e.grupos.map((g) => (
            <div key={g.ambiente} className="rounded-2xl border border-ink-100 bg-white">
              <p className="rounded-t-2xl border-b border-ink-100 bg-concrete-50 px-4 py-2.5 font-display font-semibold text-ink-900">
                {g.ambiente}
              </p>
              <ul className="divide-y divide-ink-50">
                {g.items.map((i) => (
                  <li key={i.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="text-ink-700">{i.label}</span>
                    <span className="shrink-0 font-semibold text-ink-900">
                      {nf(i.qty)} {unidad(i.unit, i.qty)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-ink-100 bg-white">
        <button
          type="button"
          onClick={() => setVerCalculo((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left font-medium text-ink-900"
          aria-expanded={verCalculo}
        >
          Cómo lo calculamos
          <ChevronDown className={cn("h-4 w-4 transition-transform", verCalculo && "rotate-180")} />
        </button>
        {verCalculo && (
          <ul className="space-y-2 border-t border-ink-100 px-5 py-4 text-sm">
            {e.desglose.map((d) => (
              <li key={d.titulo}>
                <span className="font-medium text-ink-900">{d.titulo}:</span> <span className="text-ink-600">{d.detalle}</span>
              </li>
            ))}
            <li className="pt-2 text-ink-500">
              No incluye: estructura (fundaciones, columnas, vigas, losas y su hierro), instalaciones, aberturas,
              revestimiento de cocina ni pintura exterior{r.techo === "chapa" ? ", ni la chapa del techo (usá la calculadora de techos)" : ""}.
              Podés sumarlos con las <a href="/calculadoras" className="font-medium text-amber-700 underline">calculadoras</a>.
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
