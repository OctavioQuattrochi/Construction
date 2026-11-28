"use client";

import { useState } from "react";
import { Check, Copy, Globe, MessageCircle, Send } from "lucide-react";
import { parseQuote, waNumber } from "@/lib/directory/quote-message";

/** Reenvío de un pedido de presupuesto: WhatsApp por comercio, copiar mensaje y ver su web. */
export function QuoteForward({
  message,
  name,
  email,
  phone,
}: {
  message: string;
  name: string;
  email: string;
  phone: string | null;
}) {
  const q = parseQuote(message);
  const [copied, setCopied] = useState<string | null>(null);

  const text = (store?: string) =>
    [
      `Hola${store ? ` ${store}` : ""}, ¿cómo están? Les escribimos de BildAp (bildap.com.ar).`,
      `Una persona${q.zona ? ` de ${q.zona}` : ""} pide presupuesto por estos materiales:`,
      "",
      q.list,
      "",
      `Pueden responderle directamente a ${name}: ${email}${phone ? ` · ${phone}` : ""}.`,
      "¡Gracias!",
    ].join("\n");

  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt("Copiá el mensaje:", value);
    }
  }

  const chip =
    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors";

  return (
    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700">
        <Send className="h-3.5 w-3.5" /> Reenviar a los comercios
      </p>

      {q.stores.length === 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-600">
          <span>No eligió comercios.</span>
          <a href="/donde-comprar" target="_blank" rel="noopener noreferrer" className="font-medium text-amber-700 underline">
            Buscá comercios de {q.zona || "su zona"}
          </a>
          <button type="button" onClick={() => copy("_", text())} className={`${chip} bg-white text-ink-700 hover:bg-ink-50`}>
            {copied === "_" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied === "_" ? "Copiado" : "Copiar mensaje"}
          </button>
        </div>
      ) : (
        <ul className="mt-2 space-y-2">
          {q.stores.map((s) => {
            const wa = waNumber(s.tel);
            return (
              <li
                key={s.nombre + s.lugar}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2"
              >
                <span className="min-w-0 text-sm">
                  <span className="font-semibold text-ink-900">{s.nombre}</span>{" "}
                  <span className="text-ink-400">{s.lugar}</span>
                  {s.tel && <span className="block text-xs text-ink-500">Tel. {s.tel}</span>}
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {wa ? (
                    <a
                      href={`https://wa.me/${wa}?text=${encodeURIComponent(text(s.nombre))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${chip} bg-[#25D366] text-white hover:opacity-90`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                  ) : (
                    <span className={`${chip} bg-ink-50 text-ink-400`}>Sin teléfono cargado</span>
                  )}
                  <button
                    type="button"
                    onClick={() => copy(s.nombre, text(s.nombre))}
                    className={`${chip} border border-ink-200 bg-white text-ink-700 hover:bg-ink-50`}
                  >
                    {copied === s.nombre ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === s.nombre ? "Copiado" : "Copiar mensaje"}
                  </button>
                  {s.url && (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className={`${chip} border border-ink-200 bg-white text-ink-700 hover:bg-ink-50`}
                    >
                      <Globe className="h-3.5 w-3.5" /> Ver web
                    </a>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-xs text-ink-500">
        Si el número no tiene WhatsApp o no está cargado, buscá el contacto en su web y pegá el mensaje copiado.
      </p>
    </div>
  );
}
