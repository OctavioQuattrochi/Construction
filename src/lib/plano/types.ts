// Tipos del "Estimar desde el plano" (beta). Todo se mide en el navegador:
// el plano no se sube a ningún servidor.

/** medido: sale del dibujo sobre el plano · manual: lo escribió el usuario · estimado: derivado (revisar). */
export type Origen = "medido" | "manual" | "estimado";
export type AmbienteTipo = "seco" | "humedo" | "exterior";
export type AberturaTipo = "puerta" | "ventana" | "puerta_ventana" | "porton";
export type Pt = [number, number]; // píxeles de la imagen del plano

export interface PlanoAmbiente {
  id: string;
  nombre: string;
  tipo: AmbienteTipo;
  largo: number | null; // m
  ancho: number | null; // m
  superficie: number | null; // m² (si no es rectangular o se cargó a mano)
  perimetro?: number | null; // m (de un polígono dibujado)
  puntos?: Pt[]; // polígono dibujado sobre el plano
  origen: Origen;
  nota: string;
  piso: boolean;
}

export interface PlanoAbertura {
  id: string;
  tipo: AberturaTipo;
  codigo: string;
  ancho: number | null;
  alto: number | null;
  cantidad: number;
  ubicacion: "exterior" | "interior";
  ambiente: string;
  origen: Origen;
}

export interface PlanoMuros {
  exterioresMl: number | null;
  interioresMl: number | null;
  espesorExtCm: number | null;
  espesorIntCm: number | null;
  origen: Origen; // de los metros lineales
  nota: string;
}

export interface PlanoAnalisis {
  alturaMuros: number | null;
  superficieCubierta: number | null; // m² del contorno dibujado
  ambientes: PlanoAmbiente[];
  muros: PlanoMuros;
  aberturas: PlanoAbertura[];
}

export interface Segmento {
  a: Pt;
  b: Pt;
  metros: number;
}

/** El plano y lo dibujado encima (en píxeles de la imagen). */
export interface PlanoDibujo {
  img: string; // data URL reducida
  w: number;
  h: number;
  escala: Segmento | null;
  verificacion: Segmento | null;
  contorno: Pt[] | null;
  tabiques: Pt[][];
}

export type MuroSistema = "hueco18" | "hueco12" | "comun" | "bloque19" | "otro";

/** Planilla de preguntas clave: decisiones que cambian el cómputo. */
export interface PlanoRespuestas {
  alturaMuros: number;
  muroExt: MuroSistema;
  muroInt: MuroSistema;
  revoque: "completo" | "monocapa" | "ninguno";
  contrapisoCm: number;
  carpeta: boolean;
  revestBanio: "no" | "1.2" | "2" | "techo";
  pintura: boolean;
  zocalos: boolean;
  techo: "losa" | "chapa" | "nose";
  dudas: string;
}
