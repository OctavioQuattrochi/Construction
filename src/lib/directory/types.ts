export type Provincia = { nombre: string; lat: number; lon: number };

export type Store = {
  id: string;
  provincia: string;
  localidad: string;
  nombre: string;
  rubro: string;
  otros: string[];
  direccion: string | null;
  telefono: string | null;
  web: string | null;
  /** Ficha en un directorio externo, cuando el comercio no tiene web propia. */
  ficha: string | null;
  /** Canal identificado: tienda online, presupuesto por WhatsApp o precios visibles. */
  canal?: "tienda" | "whatsapp" | "precios" | null;
  lat: number;
  lon: number;
  /** Ubicación aproximada (centroide provincial). */
  aprox?: boolean;
};

/** Zona elegida por la persona (por GPS o a mano). Nunca se guarda la posición exacta. */
export type Zone = {
  provincia: string;
  localidad?: string;
  lat: number;
  lon: number;
  source: "gps" | "manual";
};
