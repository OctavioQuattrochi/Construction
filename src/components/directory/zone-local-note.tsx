"use client";

import Link from "next/link";
import { STORES } from "@/lib/directory/data";
import { useZone } from "./use-zone";

/**
 * En el comparador: fuera de Córdoba los precios en línea son de cadenas
 * nacionales; los comercios locales del directorio no publican precios, así
 * que se los ofrece para pedirles presupuesto.
 */
export function ZoneLocalNote() {
  const [zone] = useZone();
  if (!zone || zone.provincia === "Córdoba") return null;
  const n = STORES.filter((s) => s.provincia === zone.provincia).length;
  return (
    <p className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-ink-700">
      En {zone.provincia}, los precios en línea que encontramos son de cadenas nacionales.
      {n > 0 ? (
        <>
          {" "}Tenemos {n} {n === 1 ? "comercio local" : "comercios locales"} que no publican precios en su web:{" "}
          <Link href="/donde-comprar" className="font-semibold text-amber-700 underline">
            pediles presupuesto
          </Link>
          .
        </>
      ) : (
        <>
          {" "}
          <Link href="/donde-comprar" className="font-semibold text-amber-700 underline">
            Mirá los comercios más cercanos
          </Link>
          .
        </>
      )}
    </p>
  );
}
