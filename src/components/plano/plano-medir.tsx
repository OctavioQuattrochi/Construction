"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Check, CircleHelp, Minus, Plus, Ruler, Trash2, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AmbienteTipo, PlanoAnalisis, PlanoDibujo, Pt } from "@/lib/plano/types";
import { aclaraciones, centroid, dist, estimarTabiques, medirPoligono, pxPorMetro, recalcular } from "@/lib/plano/geometry";
import { areaDe } from "@/lib/plano/estimate";
import { fieldCls, nf } from "./plano-parts";

type Fase = "escala" | "verificar" | "ambientes" | "contorno" | "tabiques";
const FASES: { id: Fase; titulo: string }[] = [
  { id: "escala", titulo: "Escala" },
  { id: "verificar", titulo: "Verificar" },
  { id: "ambientes", titulo: "Ambientes" },
  { id: "contorno", titulo: "Contorno" },
  { id: "tabiques", titulo: "Tabiques" },
];
const NOMBRES = ["Dormitorio", "Baño", "Cocina", "Estar", "Comedor", "Estar-comedor", "Lavadero", "Pasillo", "Galería", "Patio", "Cochera", "Placard"];
const ZOOMS = [1, 1.5, 2, 3, 4, 6];

export function tipoPorNombre(n: string): AmbienteTipo {
  if (/bañ|bano|toilet|cocina|lavadero/i.test(n)) return "humedo";
  if (/galer|patio|terraza|jard|balc|vereda/i.test(n)) return "exterior";
  return "seco";
}

export function PlanoMedir({
  dibujo: d,
  analisis: a,
  onChange,
  onListo,
}: {
  dibujo: PlanoDibujo;
  analisis: PlanoAnalisis;
  onChange: (d: PlanoDibujo, a: PlanoAnalisis) => void;
  onListo: () => void;
}) {
  const [fase, setFase] = useState<Fase>(d.escala ? (a.ambientes.length ? "ambientes" : "verificar") : "escala");
  const [medir, setMedir] = useState(false);
  const [puntos, setPuntos] = useState<Pt[]>([]);
  const [hover, setHover] = useState<Pt | null>(null);
  const [medida, setMedida] = useState<[Pt, Pt] | null>(null);
  const [metros, setMetros] = useState("");
  const [nuevo, setNuevo] = useState<Pt[] | null>(null); // polígono cerrado esperando nombre
  const [nombre, setNombre] = useState("");
  const [zoom, setZoom] = useState(1);
  const [baseW, setBaseW] = useState(800);
  const box = useRef<HTMLDivElement>(null);
  const centro = useRef<[number, number] | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBaseW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Al hacer zoom, mantiene centrada la misma zona del plano.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !centro.current) return;
    el.scrollLeft = centro.current[0] * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = centro.current[1] * el.scrollHeight - el.clientHeight / 2;
    centro.current = null;
  }, [zoom]);

  const dispW = baseW * zoom;
  const k = d.w / dispW; // píxeles de imagen por píxel de pantalla
  const ppm = pxPorMetro(d.escala);
  const herramienta: Fase | "medir" = medir ? "medir" : fase;
  const dosPuntos = herramienta === "escala" || herramienta === "verificar" || herramienta === "medir";
  const pendienteMetros = (fase === "escala" || fase === "verificar") && !medir && puntos.length === 2;

  function cambiarZoom(dir: 1 | -1) {
    const el = box.current;
    if (el) centro.current = [(el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, (el.scrollTop + el.clientHeight / 2) / el.scrollHeight];
    const i = ZOOMS.indexOf(zoom);
    setZoom(ZOOMS[Math.min(Math.max(i + dir, 0), ZOOMS.length - 1)]);
  }

  /**
   * Imán: al primer punto (para cerrar) y a líneas horizontales/verticales.
   * No se pega a esquinas de otros dibujos: entre la cara interior de un
   * ambiente y la exterior de la casa está el espesor del muro.
   */
  function snap(p: Pt): Pt {
    if (puntos.length >= 3 && dist(p, puntos[0]) < 12 * k) return puntos[0];
    const prev = puntos[puntos.length - 1];
    if (prev) {
      const dx = Math.abs(p[0] - prev[0]);
      const dy = Math.abs(p[1] - prev[1]);
      if (dy < dx * 0.1) return [p[0], prev[1]];
      if (dx < dy * 0.1) return [prev[0], p[1]];
    }
    return p;
  }

  function toImg(e: React.MouseEvent): Pt {
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    return [((e.clientX - rect.left) / rect.width) * d.w, ((e.clientY - rect.top) / rect.height) * d.h];
  }

  const commit = (nd: PlanoDibujo, na: PlanoAnalisis = a) => onChange(nd, recalcular(na, nd));

  function click(e: React.MouseEvent) {
    if (pendienteMetros || nuevo) return;
    const p = snap(toImg(e));
    if (dosPuntos) {
      const next = puntos.length >= 2 ? [p] : [...puntos, p];
      setPuntos(next);
      if (herramienta === "medir") setMedida(next.length === 2 ? [next[0], next[1]] : null);
      return;
    }
    if (herramienta === "ambientes" || herramienta === "contorno") {
      if (puntos.length >= 3 && p === puntos[0]) return cerrar();
      setPuntos([...puntos, p]);
      return;
    }
    // tabiques: tocar dos veces el último punto termina el tramo
    if (puntos.length >= 2 && dist(p, puntos[puntos.length - 1]) < 12 * k) return terminarTramo();
    setPuntos([...puntos, p]);
  }

  function cerrar() {
    if (puntos.length < 3) return;
    if (fase === "contorno") {
      commit({ ...d, contorno: puntos });
      setPuntos([]);
      setFase("tabiques");
    } else {
      setNuevo(puntos);
      setNombre("");
      setPuntos([]);
    }
  }

  function terminarTramo() {
    if (puntos.length < 2) return;
    commit({ ...d, tabiques: [...d.tabiques, puntos] }, { ...a, muros: { ...a.muros, origen: "medido" } });
    setPuntos([]);
  }

  function confirmarMetros() {
    const m = parseFloat(metros.replace(",", "."));
    if (!(m > 0) || puntos.length !== 2) return;
    const seg = { a: puntos[0], b: puntos[1], metros: m };
    commit(fase === "escala" ? { ...d, escala: seg } : { ...d, verificacion: seg });
    setPuntos([]);
    setMetros("");
    setFase(fase === "escala" ? "verificar" : "ambientes");
  }

  function guardarAmbiente(n: string) {
    if (!nuevo || !ppm) return;
    let base = n.trim().slice(0, 50) || `Ambiente ${a.ambientes.length + 1}`;
    const iguales = a.ambientes.filter((x) => x.nombre === base || x.nombre.startsWith(base + " ")).length;
    if (iguales > 0 && NOMBRES.includes(base)) base = `${base} ${iguales + 1}`;
    const tipo = tipoPorNombre(base);
    const m = medirPoligono(nuevo, ppm);
    const amb = {
      id: `m${Date.now().toString(36)}`,
      nombre: base,
      tipo,
      ...m,
      superficie: m.largo ? null : m.superficie,
      puntos: nuevo,
      origen: "medido" as const,
      nota: "",
      piso: tipo !== "exterior",
    };
    onChange(d, { ...a, ambientes: [...a.ambientes, amb] });
    setNuevo(null);
  }

  const lista = aclaraciones(a, d);
  const hecho: Record<Fase, boolean> = {
    escala: !!d.escala,
    verificar: !!d.verificacion,
    ambientes: a.ambientes.length > 0,
    contorno: !!d.contorno,
    tabiques: !!a.muros.interioresMl,
  };
  const enCurso = [...puntos, ...(hover && puntos.length && !pendienteMetros && !nuevo ? [hover] : [])];
  const etiqueta = (p: Pt, texto: string, color = "#111") => (
    <text
      x={p[0]}
      y={p[1]}
      fontSize={13 * k}
      textAnchor="middle"
      dominantBaseline="middle"
      fill={color}
      stroke="#fff"
      strokeWidth={4 * k}
      paintOrder="stroke"
      className="pointer-events-none select-none font-semibold"
    >
      {texto}
    </text>
  );
  const mitad = (p: Pt, q: Pt): Pt => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const pts = (p: Pt[]) => p.map((q) => q.join(",")).join(" ");

  const instrucciones: Record<Fase, string> = {
    escala:
      puntos.length === 0
        ? "Buscá una cota que conozcas (cuanto más larga, mejor) y tocá uno de sus extremos."
        : puntos.length === 1
          ? "Ahora tocá el otro extremo de la cota."
          : "¿Cuánto mide esa cota según el plano?",
    verificar:
      puntos.length < 2
        ? "Medí otra cota distinta (mejor si va en la otra dirección) para confirmar que el plano no está deformado."
        : "¿Cuánto dice el plano que mide?",
    ambientes: nuevo
      ? "¿Qué ambiente es?"
      : "Tocá las esquinas de cada ambiente por dentro de los muros. Para cerrarlo, tocá el primer punto.",
    contorno: "Recorré el borde exterior de la casa tocando cada esquina, y cerralo tocando el primer punto.",
    tabiques: "Trazá los muros interiores: tocá el inicio y el final de cada tramo y después “Terminar tramo”.",
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      {/* Plano */}
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-ink-200 bg-white">
            <button type="button" aria-label="Alejar" onClick={() => cambiarZoom(-1)} className="p-2 text-ink-600 hover:text-ink-900">
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-12 text-center text-xs font-medium text-ink-500">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Acercar" onClick={() => cambiarZoom(1)} className="p-2 text-ink-600 hover:text-ink-900">
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            disabled={!ppm}
            onClick={() => {
              setMedir((m) => !m);
              setPuntos([]);
              setMedida(null);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm disabled:opacity-40",
              medir ? "border-sky-500 bg-sky-500 text-white" : "border-ink-200 bg-white text-ink-700"
            )}
          >
            <Ruler className="h-4 w-4" /> Medir
          </button>
          {puntos.length > 0 && !pendienteMetros && (
            <button type="button" onClick={() => setPuntos(puntos.slice(0, -1))} className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-sm text-ink-700">
              <Undo2 className="h-4 w-4" /> Deshacer punto
            </button>
          )}
          {fase === "tabiques" && !medir && puntos.length >= 2 && (
            <button type="button" onClick={terminarTramo} className="rounded-full bg-amber-500 px-3 py-1.5 text-sm font-semibold text-ink-950">
              Terminar tramo
            </button>
          )}
          {(fase === "ambientes" || fase === "contorno") && !medir && puntos.length >= 3 && (
            <button type="button" onClick={cerrar} className="rounded-full bg-amber-500 px-3 py-1.5 text-sm font-semibold text-ink-950">
              Cerrar
            </button>
          )}
          {medir && medida && ppm > 0 && (
            <span className="rounded-full bg-sky-100 px-3 py-1.5 text-sm font-semibold text-sky-800">{nf(dist(medida[0], medida[1]) / ppm)} m</span>
          )}
        </div>
        <div ref={box} className="h-[60vh] overflow-auto rounded-2xl border border-ink-200 bg-concrete-50 md:h-[70vh]">
          <div className="relative" style={{ width: dispW, height: (dispW * d.h) / d.w }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.img} alt="Plano" draggable={false} className="block h-full w-full select-none" />
            <svg
              viewBox={`0 0 ${d.w} ${d.h}`}
              className={cn("absolute inset-0 h-full w-full", pendienteMetros || nuevo ? "cursor-default" : "cursor-crosshair")}
              onClick={click}
              onMouseMove={(e) => setHover(snap(toImg(e)))}
              onMouseLeave={() => setHover(null)}
            >
              {d.contorno && <polygon points={pts(d.contorno)} fill="none" stroke="#0f172a" strokeWidth={3} vectorEffect="non-scaling-stroke" />}
              {a.ambientes.map(
                (x) =>
                  x.puntos && (
                    <g key={x.id}>
                      <polygon points={pts(x.puntos)} fill="rgba(245,158,11,.18)" stroke="#d97706" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                      {etiqueta(centroid(x.puntos), `${x.nombre} · ${nf(areaDe(x))} m²`, "#92400e")}
                    </g>
                  )
              )}
              {d.tabiques.map((t, i) => (
                <polyline key={i} points={pts(t)} fill="none" stroke="#dc2626" strokeWidth={3} vectorEffect="non-scaling-stroke" />
              ))}
              {[d.escala, d.verificacion].map(
                (s, i) =>
                  s && (
                    <g key={i}>
                      <line x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={i ? "#7c3aed" : "#0284c7"} strokeWidth={3} vectorEffect="non-scaling-stroke" />
                      {etiqueta(mitad(s.a, s.b), `${nf(s.metros)} m`, i ? "#6d28d9" : "#0369a1")}
                    </g>
                  )
              )}
              {nuevo && <polygon points={pts(nuevo)} fill="rgba(245,158,11,.35)" stroke="#d97706" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
              {enCurso.length > 0 && (
                <polyline
                  points={pts(enCurso)}
                  fill="none"
                  stroke={dosPuntos ? "#0284c7" : "#d97706"}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {enCurso.length > 1 && ppm > 0 && etiqueta(mitad(enCurso[enCurso.length - 2], enCurso[enCurso.length - 1]), `${nf(dist(enCurso[enCurso.length - 2], enCurso[enCurso.length - 1]) / ppm)} m`, "#0f172a")}
              {puntos.map((p, i) => (
                <circle key={i} cx={p[0]} cy={p[1]} r={(i === 0 && !dosPuntos ? 7 : 5) * k} fill={i === 0 && !dosPuntos ? "#f59e0b" : "#fff"} stroke="#0f172a" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
          </div>
        </div>
        <p className="mt-2 text-xs text-ink-500">Acercá con + para marcar con precisión. Las líneas casi rectas se enderezan solas.</p>
      </div>

      {/* Guía */}
      <aside className="space-y-4">
        <ol className="grid grid-cols-5 gap-1">
          {FASES.map((f, i) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => {
                  setFase(f.id);
                  setPuntos([]);
                  setMedir(false);
                  setNuevo(null);
                }}
                disabled={i > 0 && !d.escala}
                className={cn(
                  "w-full rounded-xl border px-1 py-2 text-center text-[11px] leading-tight transition-colors disabled:opacity-40",
                  fase === f.id ? "border-amber-500 bg-amber-50 font-semibold text-ink-900" : "border-ink-100 bg-white text-ink-500"
                )}
              >
                <span className={cn("mx-auto mb-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold", hecho[f.id] ? "bg-emerald-500 text-white" : "bg-ink-100 text-ink-500")}>
                  {hecho[f.id] ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {f.titulo}
              </button>
            </li>
          ))}
        </ol>

        <div className="rounded-2xl border border-ink-100 bg-white p-4">
          <p className="text-sm text-ink-800">{medir ? "Tocá dos puntos para medir una distancia." : instrucciones[fase]}</p>

          {pendienteMetros && (
            <div className="mt-3 flex gap-2">
              <input
                autoFocus
                inputMode="decimal"
                aria-label="Medida de la cota en metros"
                placeholder="Ej.: 4,50"
                value={metros}
                onChange={(e) => setMetros(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && confirmarMetros()}
                className={fieldCls}
              />
              <span className="self-center text-sm text-ink-500">m</span>
              <button type="button" onClick={confirmarMetros} className="rounded-lg bg-amber-500 px-4 text-sm font-semibold text-ink-950">
                Listo
              </button>
            </div>
          )}

          {fase === "escala" && d.escala && !pendienteMetros && (
            <p className="mt-2 text-xs text-ink-500">Escala marcada: {nf(d.escala.metros)} m. Podés volver a marcarla tocando otra cota.</p>
          )}
          {fase === "verificar" && !pendienteMetros && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              {d.verificacion && <span className="text-ink-500">Verificada con {nf(d.verificacion.metros)} m.</span>}
              <button type="button" onClick={() => setFase("ambientes")} className="font-medium text-amber-700 underline">
                {d.verificacion ? "Seguir con los ambientes" : "Omitir este paso"}
              </button>
            </div>
          )}

          {fase === "ambientes" && nuevo && (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {NOMBRES.map((n) => (
                  <button key={n} type="button" onClick={() => guardarAmbiente(n)} className="rounded-full border border-ink-200 px-2.5 py-1 text-xs text-ink-700 hover:border-amber-400">
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  autoFocus
                  aria-label="Nombre del ambiente"
                  placeholder="U otro nombre…"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && guardarAmbiente(nombre)}
                  className={fieldCls}
                />
                <button type="button" onClick={() => guardarAmbiente(nombre)} className="rounded-lg bg-amber-500 px-3 text-sm font-semibold text-ink-950">
                  OK
                </button>
                <button type="button" aria-label="Descartar" onClick={() => setNuevo(null)} className="rounded-lg border border-ink-200 px-2 text-ink-500">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {fase === "ambientes" && a.ambientes.length > 0 && !nuevo && (
            <>
              <ul className="mt-3 max-h-48 divide-y divide-ink-50 overflow-auto text-sm">
                {a.ambientes.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="text-ink-700">{x.nombre}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-medium text-ink-900">{nf(areaDe(x))} m²</span>
                      <button type="button" aria-label={`Borrar ${x.nombre}`} onClick={() => onChange(d, { ...a, ambientes: a.ambientes.filter((y) => y.id !== x.id) })} className="text-ink-300 hover:text-red-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => setFase("contorno")} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700">
                Ya marqué todos <ArrowRight className="h-4 w-4" />
              </button>
            </>
          )}

          {fase === "contorno" && d.contorno && (
            <p className="mt-2 text-xs text-ink-500">
              Contorno: {nf(a.muros.exterioresMl ?? 0)} m de muro exterior · {nf(a.superficieCubierta ?? 0)} m².{" "}
              <button type="button" onClick={() => commit({ ...d, contorno: null }, { ...a, superficieCubierta: null, muros: { ...a.muros, exterioresMl: null } })} className="font-medium text-amber-700 underline">
                Rehacer
              </button>
            </p>
          )}

          {fase === "tabiques" && (
            <div className="mt-3 space-y-2 text-xs text-ink-500">
              {a.muros.interioresMl ? (
                <p>
                  Tabiques: <strong className="text-ink-900">{nf(a.muros.interioresMl)} m</strong>
                  {a.muros.origen === "estimado" ? " (estimado desde los ambientes)" : ""}.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const v = estimarTabiques(a);
                    if (v) onChange({ ...d, tabiques: [] }, { ...a, muros: { ...a.muros, interioresMl: v, origen: "estimado" } });
                  }}
                  disabled={!estimarTabiques(a)}
                  className="font-medium text-amber-700 underline disabled:text-ink-300 disabled:no-underline"
                  title="Cada tabique es borde de dos ambientes: (suma de perímetros − contorno) / 2"
                >
                  Estimar desde los ambientes
                </button>
                {d.tabiques.length > 0 && (
                  <button type="button" onClick={() => commit({ ...d, tabiques: [] }, { ...a, muros: { ...a.muros, interioresMl: null } })} className="font-medium text-ink-500 underline">
                    Borrar tramos
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {lista.length > 0 && (
          <div className="rounded-2xl border border-ink-100 bg-white p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">Para aclarar</p>
            <ul className="space-y-2 text-sm">
              {lista.map((x) => (
                <li key={x.texto} className="flex gap-2">
                  {x.nivel === "pregunta" ? (
                    <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  ) : (
                    <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", x.nivel === "falta" ? "text-red-500" : "text-amber-500")} />
                  )}
                  <span className="text-ink-700">{x.texto}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={onListo}
          disabled={!d.escala || a.ambientes.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 font-semibold text-ink-950 hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Revisar medidas <ArrowRight className="h-4 w-4" />
        </button>
      </aside>
    </div>
  );
}
