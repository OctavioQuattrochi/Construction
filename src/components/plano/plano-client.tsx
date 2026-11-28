"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, FileText, HardHat, Loader2, RotateCcw, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlanoAnalisis, PlanoDibujo, PlanoRespuestas } from "@/lib/plano/types";
import { defaultRespuestas, estimar, resumenTexto } from "@/lib/plano/estimate";
import { aclaraciones } from "@/lib/plano/geometry";
import { EstimadoView, MedidasStep, PreguntasStep, nf } from "./plano-parts";
import { PlanoMedir } from "./plano-medir";

const DRAFT_KEY = "bildap:plano";
const MAX_EDGE = 2400; // suficiente para marcar con precisión y liviano para guardar el borrador
const PASOS = ["Plano", "Medidas", "Preguntas clave", "Estimado"] as const;

type Draft = { analisis: PlanoAnalisis; respuestas: PlanoRespuestas; dibujo: PlanoDibujo; archivo: string; nota?: string };

const vacio = (): PlanoAnalisis => ({
  alturaMuros: null,
  superficieCubierta: null,
  ambientes: [],
  muros: { exterioresMl: null, interioresMl: null, espesorExtCm: null, espesorIntCm: null, origen: "medido", nota: "" },
  aberturas: [],
});

/** Imagen o primera hoja del PDF → JPEG reducido. Todo en el navegador: el plano no se sube. */
async function cargarPlano(file: File): Promise<{ img: string; w: number; h: number; nota?: string }> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  let nota: string | undefined;
  if (file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    if (doc.numPages > 1) nota = `El PDF tiene ${doc.numPages} hojas: usamos la primera. Si la planta está en otra, exportá esa hoja sola.`;
    const page = await doc.getPage(1);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: MAX_EDGE / Math.max(v1.width, v1.height) });
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
  } else {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const s = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    canvas.width = Math.round(bmp.width * s);
    canvas.height = Math.round(bmp.height * s);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  }
  return { img: canvas.toDataURL("image/jpeg", 0.85), w: canvas.width, h: canvas.height, nota };
}

export function PlanoClient() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paso, setPaso] = useState(0);
  const [sinImagen, setSinImagen] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // Borrador local (incluye la imagen reducida si entra en el almacenamiento del navegador).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as Draft;
        if (d?.dibujo && d?.analisis) {
          setDraft(d);
          setPaso(d.dibujo.escala ? 1 : 0);
        }
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!draft) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      setSinImagen(false);
    } catch {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, dibujo: { ...draft.dibujo, img: "" } }));
        setSinImagen(true);
      } catch {}
    }
  }, [draft]);

  async function elegir(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!(f.type === "application/pdf" || /^image\/(jpeg|png|webp)$/.test(f.type))) {
      return setError("Subí el plano en JPG, PNG, WEBP o PDF.");
    }
    setCargando(true);
    try {
      const { img, w, h, nota } = await cargarPlano(f);
      if (draft && !draft.dibujo.img) {
        // Recupera la imagen de un borrador guardado sin ella.
        const mismo = draft.dibujo.w === w && draft.dibujo.h === h;
        setDraft({ ...draft, dibujo: mismo ? { ...draft.dibujo, img } : { img, w, h, escala: null, verificacion: null, contorno: null, tabiques: [] } });
        if (!mismo) toast.info("Es otra imagen: volvé a marcar la escala.");
      } else {
        const analisis = vacio();
        setDraft({ analisis, respuestas: defaultRespuestas(analisis), dibujo: { img, w, h, escala: null, verificacion: null, contorno: null, tabiques: [] }, archivo: f.name, nota });
        setPaso(0);
      }
    } catch {
      setError("No pudimos abrir el archivo. Probá con otra imagen o exportá el plano como JPG.");
    } finally {
      setCargando(false);
    }
  }

  function reiniciar() {
    if (!confirm("¿Empezar con otro plano? Se descarta esta medición.")) return;
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setDraft(null);
    setPaso(0);
  }

  const irA = (p: number) => {
    setPaso(p);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const est = useMemo(() => (draft ? estimar(draft.analisis, draft.respuestas) : null), [draft]);

  const selector = (
    <input
      type="file"
      accept="image/jpeg,image/png,image/webp,application/pdf"
      className="sr-only"
      onChange={(e) => elegir(e.target.files?.[0])}
      disabled={cargando}
    />
  );

  // ------------------------------------------------------------ subir
  if (!draft) {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              elegir(e.dataTransfer.files?.[0]);
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink-200 px-6 py-14 text-center transition-colors hover:border-amber-400 hover:bg-concrete-50"
          >
            {selector}
            {cargando ? <Loader2 className="h-12 w-12 animate-spin text-amber-500" /> : <Upload className="h-12 w-12 text-ink-300" />}
            <p className="mt-4 font-semibold text-ink-900">{cargando ? "Abriendo el plano…" : "Subí el plano de tu obra"}</p>
            <p className="mt-1 text-sm text-ink-500">Arrastralo acá o tocá para elegirlo · JPG, PNG o PDF</p>
          </label>
          {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <p className="mt-4 text-xs text-ink-500">
            El plano no sale de tu dispositivo: se mide en tu navegador. Solo se guarda en BildAp lo que decidas cargar en tu obra.
          </p>
        </div>

        <aside className="space-y-4 text-sm text-ink-600">
          <div className="rounded-3xl border border-ink-100 bg-white p-6">
            <h2 className="font-display font-semibold text-ink-900">Cómo funciona</h2>
            <ol className="mt-3 space-y-2.5">
              {[
                "Marcás una cota que conozcas: con eso sabemos la escala.",
                "Tocás las esquinas de cada ambiente, el contorno de la casa y los tabiques. Medimos todo solos.",
                "Revisás las medidas y respondés unas preguntas clave.",
                "Te armamos el estimado de materiales por ambiente y lo guardás en Mi obra.",
              ].map((t, i) => (
                <li key={t} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-3xl border border-ink-100 bg-concrete-50 p-6">
            <h2 className="font-display font-semibold text-ink-900">Para que salga mejor</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              <li>Una planta por vez, con las cotas legibles.</li>
              <li>Si es una foto, sacala de frente, con el plano bien plano y buena luz.</li>
              <li>El PDF del plano es lo más preciso.</li>
            </ul>
          </div>
        </aside>
      </div>
    );
  }

  // ------------------------------------------------------------ medir / revisar / estimar
  const { analisis: a, respuestas: r, dibujo: d } = draft;
  const items = est?.grupos.flatMap((g) => g.items) ?? [];
  const faltan = aclaraciones(a, d).filter((x) => x.nivel === "falta").length;

  return (
    <div ref={top} className="mx-auto max-w-6xl scroll-mt-24">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm text-ink-500">
          <FileText className="mr-1.5 inline h-4 w-4 text-amber-500" />
          {draft.archivo} · {a.ambientes.length} ambientes
          {a.superficieCubierta ? ` · ${nf(a.superficieCubierta)} m²` : ""}
        </p>
        <button type="button" onClick={reiniciar} className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900">
          <RotateCcw className="h-4 w-4" /> Otro plano
        </button>
      </div>
      {draft.nota && <p className="mb-4 rounded-xl bg-concrete-50 px-4 py-2.5 text-sm text-ink-600">{draft.nota}</p>}

      <nav aria-label="Pasos" className="mb-6 grid grid-cols-4 gap-2">
        {PASOS.map((p, i) => (
          <button
            key={p}
            type="button"
            onClick={() => irA(i)}
            disabled={i >= 2 && a.ambientes.length === 0}
            aria-current={paso === i ? "step" : undefined}
            className={cn(
              "rounded-2xl border px-3 py-2.5 text-left text-sm transition-colors disabled:opacity-40",
              paso === i ? "border-amber-500 bg-amber-50 font-semibold text-ink-900" : "border-ink-100 bg-white text-ink-500 hover:border-amber-300"
            )}
          >
            <span className="block text-xs text-amber-600">Paso {i + 1}</span>
            {p}
          </button>
        ))}
      </nav>

      {paso === 0 &&
        (d.img ? (
          <PlanoMedir dibujo={d} analisis={a} onChange={(dibujo, analisis) => setDraft({ ...draft, dibujo, analisis })} onListo={() => irA(1)} />
        ) : (
          <label className="flex cursor-pointer flex-col items-center rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50/50 p-10 text-center">
            {selector}
            <Upload className="h-10 w-10 text-amber-500" />
            <p className="mt-3 font-semibold text-ink-900">Volvé a subir {draft.archivo} para seguir marcando</p>
            <p className="mt-1 text-sm text-ink-500">Las medidas que ya tomaste se conservan.</p>
          </label>
        ))}
      {sinImagen && paso === 0 && d.img && (
        <p className="mt-3 text-xs text-ink-500">El plano es pesado para guardarlo en el navegador: si recargás la página, vas a tener que volver a subirlo (las medidas quedan).</p>
      )}
      {paso === 1 && <MedidasStep a={a} onChange={(analisis) => setDraft({ ...draft, analisis })} />}
      {paso === 2 && <PreguntasStep a={a} r={r} onChange={(respuestas) => setDraft({ ...draft, respuestas })} />}
      {paso === 3 && est && (
        <>
          <EstimadoView e={est} r={r} onFix={() => irA(1)} />
          {items.length > 0 && (
            <GuardarEnObra
              draft={draft}
              items={items}
              superficie={a.superficieCubierta ?? est.superficiePisos}
              onSaved={(id) => {
                try {
                  localStorage.removeItem(DRAFT_KEY);
                } catch {}
                router.push(`/mi-obra/${id}?tab=materiales`);
              }}
            />
          )}
        </>
      )}

      {paso > 0 && (
        <div className="mt-8 flex items-center justify-between">
          <button type="button" onClick={() => irA(paso - 1)} className="inline-flex items-center gap-2 rounded-full border border-ink-200 px-5 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
            <ArrowLeft className="h-4 w-4" /> {PASOS[paso - 1]}
          </button>
          {paso < PASOS.length - 1 && (
            <button type="button" onClick={() => irA(paso + 1)} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-2.5 text-sm font-semibold text-ink-950 hover:bg-amber-600">
              {PASOS[paso + 1]} <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      {paso === 1 && faltan > 0 && (
        <p className="mt-4 text-center text-xs text-ink-500">Faltan {faltan} dato(s): mirá “Para aclarar” en el paso Plano.</p>
      )}
    </div>
  );
}

function GuardarEnObra({
  draft,
  items,
  superficie,
  onSaved,
}: {
  draft: Draft;
  items: { label: string; qty: number; unit?: string; ambiente: string }[];
  superficie: number;
  onSaved: (obraId: string) => void;
}) {
  const [obras, setObras] = useState<{ id: string; name: string }[] | null>(null);
  const [destino, setDestino] = useState("nueva");
  const [nombre, setNombre] = useState("Mi obra desde el plano");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetch("/api/obra-materials")
      .then((r) => r.json())
      .then((j) => setObras(j.obras ?? []))
      .catch(() => setObras([]));
  }, []);

  async function guardar() {
    setGuardando(true);
    try {
      const res = await fetch("/api/plano/guardar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(destino === "nueva" ? { nuevaObra: nombre.trim() || "Mi obra desde el plano" } : { obraId: destino }),
          superficie: superficie > 0 ? superficie : undefined,
          resumen: resumenTexto(draft.analisis, draft.respuestas),
          items: items.map((i) => ({ label: i.label, qty: i.qty, unit: i.unit, ambiente: i.ambiente })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.obraId) throw new Error(json.error || "No se pudo guardar.");
      toast.success("Estimado guardado en tu obra");
      onSaved(json.obraId);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar.");
      setGuardando(false);
    }
  }

  return (
    <div className="mt-6 rounded-3xl border border-ink-100 bg-ink-950 p-6 text-white">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
        <HardHat className="h-5 w-5 text-amber-400" /> Guardar en Mi obra
      </h3>
      <p className="mt-1 text-sm text-white/70">
        Se cargan {items.length} materiales agrupados por ambiente y una nota en el libro de obra con las medidas y tus respuestas.
        {superficie > 0 && ` Superficie de la obra: ${nf(superficie)} m².`}
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <select
          aria-label="Obra de destino"
          value={destino}
          onChange={(e) => setDestino(e.target.value)}
          className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white [&>option]:text-ink-900"
        >
          <option value="nueva">Crear una obra nueva</option>
          {(obras ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        {destino === "nueva" && (
          <input
            aria-label="Nombre de la obra nueva"
            value={nombre}
            onChange={(e) => setNombre(e.target.value.slice(0, 120))}
            className="flex-1 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white placeholder:text-white/40"
          />
        )}
        <button
          type="button"
          onClick={guardar}
          disabled={guardando}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 font-semibold text-ink-950 hover:bg-amber-400 disabled:opacity-60"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Guardar
        </button>
      </div>
    </div>
  );
}
