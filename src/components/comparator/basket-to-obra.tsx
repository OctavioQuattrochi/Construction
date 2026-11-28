"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HardHat, Loader2 } from "lucide-react";
import { AMBIENTES_SUGERIDOS } from "@/lib/obra-ambientes";
import type { BasketItem } from "./use-basket";

/** Pasa la lista de compra a una obra de la cuenta (queda guardada en Mi obra). */
export function BasketToObra({ items }: { items: BasketItem[] }) {
  const router = useRouter();
  const [obras, setObras] = useState<{ id: string; name: string }[] | null>(null);
  const [obraId, setObraId] = useState("");
  const [ambiente, setAmbiente] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    try {
      const res = await fetch("/api/obra-materials");
      if (res.status === 401) {
        toast.info("Iniciá sesión para guardar la lista en Mi obra.");
        router.push("/ingresar");
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error();
      if (!json.obras?.length) {
        toast.info("Creá tu obra primero.");
        router.push("/mi-obra");
        return;
      }
      setObras(json.obras);
      setObraId(json.obras[0].id);
    } catch {
      toast.error("No pudimos cargar tus obras.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    try {
      const res = await fetch("/api/obra-materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          obraId,
          source: "comparador",
          items: items.slice(0, 40).map((i) => ({
            label: i.title.slice(0, 160),
            qty: i.qty,
            unitPrice: i.unitPrice,
            store: i.store.slice(0, 80),
            url: i.url.slice(0, 500),
            ambiente: ambiente.trim() || undefined,
          })),
        }),
      });
      if (!res.ok) throw new Error();
      toast.success("Lista guardada en tu obra");
      router.push(`/mi-obra/${obraId}?tab=materiales`);
    } catch {
      toast.error("No pudimos guardar la lista. Probá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  const btn =
    "flex w-full items-center justify-center gap-2 rounded-full bg-amber-500 py-2.5 text-sm font-semibold text-ink-950 hover:bg-amber-400 disabled:opacity-60";

  if (!obras)
    return (
      <button type="button" onClick={start} disabled={busy} className={btn}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardHat className="h-4 w-4" />}
        Pasar a Mi obra
      </button>
    );

  return (
    <div className="space-y-2 rounded-2xl border border-amber-200 bg-white p-3">
      {obras.length > 1 && (
        <select
          value={obraId}
          onChange={(e) => setObraId(e.target.value)}
          aria-label="Obra"
          className="w-full rounded-xl border border-ink-200 px-3 py-2 text-sm"
        >
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      )}
      <input
        value={ambiente}
        onChange={(e) => setAmbiente(e.target.value)}
        list="ambientes-lista"
        maxLength={60}
        placeholder="Ambiente (opcional): Cocina, Baño…"
        aria-label="Ambiente"
        className="w-full rounded-xl border border-ink-200 px-3 py-2 text-sm outline-none focus:border-amber-500"
      />
      <datalist id="ambientes-lista">
        {AMBIENTES_SUGERIDOS.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <button type="button" onClick={send} disabled={busy || !obraId} className={btn}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        Guardar en {obras.find((o) => o.id === obraId)?.name ?? "mi obra"}
      </button>
    </div>
  );
}
