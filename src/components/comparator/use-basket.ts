"use client";

import { useCallback, useEffect, useState } from "react";

export interface BasketItem {
  id: string; // storeId + título
  title: string;
  store: string;
  storeId: string;
  unitPrice: number;
  url: string;
  qty: number;
}

const KEY = "bildap:lista";
const EVT = "bildap-lista";

function read(): BasketItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

// Lista de compra, persistida en el navegador y sincronizada entre todas las
// instancias (el comparador agrega; el botón flotante global la muestra).
export function useBasket() {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setItems(read());
    setReady(true);
    const sync = () =>
      setItems((cur) => {
        const next = read();
        return JSON.stringify(next) === JSON.stringify(cur) ? cur : next;
      });
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      const s = JSON.stringify(items);
      if (localStorage.getItem(KEY) !== s) {
        localStorage.setItem(KEY, s);
        window.dispatchEvent(new Event(EVT));
      }
    } catch {
      /* almacenamiento no disponible */
    }
  }, [items, ready]);

  const add = useCallback(
    (item: Omit<BasketItem, "qty" | "id"> & { id?: string }) => {
      const id = `${item.storeId}:${item.title}`;
      setItems((prev) => {
        const idx = prev.findIndex((p) => p.id === id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
          return next;
        }
        return [...prev, { ...item, id, qty: 1 }];
      });
    },
    []
  );

  const setQty = useCallback((id: string, qty: number) => {
    setItems((prev) =>
      qty <= 0
        ? prev.filter((p) => p.id !== id)
        : prev.map((p) => (p.id === id ? { ...p, qty } : p))
    );
  }, []);

  const remove = useCallback(
    (id: string) => setItems((prev) => prev.filter((p) => p.id !== id)),
    []
  );

  const clear = useCallback(() => setItems([]), []);

  const total = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const count = items.reduce((s, i) => s + i.qty, 0);

  // Total por tienda (comprando cada ítem donde está más barato).
  const byStore = Array.from(
    items.reduce((m, i) => {
      const cur = m.get(i.storeId) ?? { store: i.store, total: 0, count: 0 };
      cur.total += i.unitPrice * i.qty;
      cur.count += i.qty;
      m.set(i.storeId, cur);
      return m;
    }, new Map<string, { store: string; total: number; count: number }>())
  )
    .map(([, v]) => v)
    .sort((a, b) => b.total - a.total);

  return { items, add, setQty, remove, clear, total, count, byStore, ready };
}
