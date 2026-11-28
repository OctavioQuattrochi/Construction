"use client";

import { useCallback, useEffect, useState } from "react";
import type { Zone } from "@/lib/directory/types";

// La zona vive solo en este dispositivo (localStorage). Es una comodidad: si el
// navegador bloquea el almacenamiento, todo funciona igual sin recordarla.
const KEY = "bildap_zone";
const EVT = "bildap-zone";

function read(): Zone | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const z = JSON.parse(raw);
    return typeof z?.provincia === "string" && typeof z?.lat === "number" && typeof z?.lon === "number"
      ? (z as Zone)
      : null;
  } catch {
    return null;
  }
}

export function useZone() {
  const [zone, setState] = useState<Zone | null>(null);

  useEffect(() => {
    setState(read());
    const sync = () => setState(read());
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setZone = useCallback((z: Zone | null) => {
    try {
      if (z) localStorage.setItem(KEY, JSON.stringify(z));
      else localStorage.removeItem(KEY);
    } catch {
      /* almacenamiento no disponible */
    }
    setState(z);
    window.dispatchEvent(new Event(EVT));
  }, []);

  return [zone, setZone] as const;
}
