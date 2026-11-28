"use client";

import { useBasket } from "./use-basket";
import { ComparatorBasket } from "./comparator-basket";

/** Lista de compra visible en todo el sitio (no solo en el comparador). */
export function GlobalBasket() {
  const basket = useBasket();
  return <ComparatorBasket basket={basket} />;
}
