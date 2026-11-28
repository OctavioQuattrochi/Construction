# BildAp — notas de continuidad (Claude Code)

Snapshot corto para retomar sin redescubrir el proyecto. Detalle en `PLAN.md`, `BACKLOG-POST-USUARIOS.md`, `DEPLOY.md`, `INTEGRACIONES.md`.

## Qué es
Plataforma de construcción para Argentina/Córdoba. El núcleo es **Mi Obra**: seguir una obra semana a semana (etapas/avance, dinero, materiales, libro de obra). Alrededor: calculadoras, comparador de precios y contenido.

## Marca
BildAp es la única identidad pública: sin nombres personales en sitio, SEO, JSON-LD ni firmas (autor por defecto: "Equipo BildAp"). En 2026-11 (a19e3a1) se quitó al fundador, su cita firmada y el badge "40+ años de experiencia" (eran sus años, no los de la plataforma). No reintroducir.

## Stack
- Next.js 15 (App Router) + TypeScript + Tailwind + Framer Motion + Prisma.
- DB: Neon Postgres. Schema con `npx prisma db push` (sin migrations); el build de Netlify solo corre `prisma generate`.
- Hosting: Netlify, auto-deploy en push a `main`. Producción: `https://bildap.com.ar` (`PRODUCTION_URL` en `src/lib/site.ts`).
- Auth: miembros con Google OAuth (`src/lib/member-auth.ts`; en producción la redirect URI es siempre `https://bildap.com.ar/api/auth/google/callback`); admin `/admin` con JWT propio.
- Integraciones: Resend (leads), GA4, Sentry (no hace nada sin DSN), Netlify Scheduled Function de precios cada 6 h (`/api/cron/refresh-prices`, requiere `CRON_SECRET`).

## Funcionalidad existente
- Mi Obra (`/mi-obra`): obras con etapas, avance ponderado, gastos, materiales, libro de obra, editores invitados, informe.
- Calculadoras por etapa → "agregar a mi obra".
- Comparador: scraping en vivo (Casa Manrique, Easy, Sodimac, Merlino, De Diego); precios de referencia ocultos por defecto. Índice/histórico de precios, lista de compra.
- `/mi-cuenta`: favoritos, presupuestos guardados, presupuesto de obra con precios reales.
- **Dónde comprar** (`/donde-comprar`): directorio nacional de 169 comercios en 24 jurisdicciones. Datos estáticos en `src/lib/directory/data.ts`, generados desde el Excel del dueño (no commiteado), sin los registros históricos. Zona por GPS (a pedido, vía Georef de datos.gob.ar) o manual; se guarda solo en el navegador (`localStorage` `bildap_zone`). El comparador filtra por esa zona (`providerServes`).
- **Pedido de presupuesto** (`/api/presupuesto`): llega a Mensajes del panel con servicio "Pedido de presupuesto" y los contactos de cada comercio. En Mensajes, cada pedido trae botones para reenviarlo a cada comercio por WhatsApp (`wa.me` con el mensaje armado), copiar el mensaje o ver su web (`quote-forward.tsx`, `quote-message.ts`). Solo 14 comercios tienen teléfono, casi todos fijos.
- **Lista de compra:** visible en todo el sitio (`GlobalBasket` en el layout de marketing; `use-basket` sincroniza entre instancias) y con "Pasar a Mi obra" para guardarla en la cuenta. En el comparador, fuera de Córdoba, `ZoneLocalNote` ofrece pedir presupuesto a los comercios locales.
- **Ambientes en Mi Obra:** `ObraMaterial.ambiente` es opcional. Los materiales se agrupan por ambiente con subtotal, y hay un botón "Pedí presupuesto de esta lista".
- **Estimar desde plano (beta)** (`/mi-obra/plano`, noindex, fuera del menú; acceso por tarjeta "Beta" en Mi Obra). Sin IA y sin costo por uso: el plano (JPG/PNG/WEBP, o la 1.ª hoja de un PDF vía `pdfjs-dist`) se abre y se mide en el navegador, no se sube. Guía en `plano-medir.tsx`: escala con una cota conocida → verificación con otra cota → ambientes (polígonos) → contorno → tabiques (o "estimar desde los ambientes"), con "Para aclarar" (`aclaraciones()` en `src/lib/plano/geometry.ts`). Después: revisar medidas + aberturas → preguntas clave → estimado por ambiente con las fórmulas de `calculators.ts` (`src/lib/plano/estimate.ts`) → `/api/plano/guardar` (obra nueva o existente, materiales `source: "plano"`, nota en el libro de obra). Borrador en `localStorage` `bildap:plano`. El imán solo cierra figuras y endereza líneas: pegarse a esquinas de otros dibujos falseaba el contorno (espesor de muro). Pendiente: leer automáticamente el texto de PDFs de CAD (falta un PDF real de ejemplo). Planos de prueba en `planos-prueba/` (ignorada por git: repo público).
- Contenido: Centro de Conocimiento (blog), noticias, profesionales, inmuebles, newsletter, contacto (form + email). Todo administrable por el CMS admin.

## Administración
Guía para el administrador: `docs/BILDAP-Guia-Rapida-Administracion.pdf` (6 páginas, no técnica). Actualizarla si cambia el panel.
- Panel `/admin`: Artículos, Categorías, Servicios, Profesionales, Inmuebles, Noticias (crear/editar/ocultar/eliminar), Mensajes (responder, marcar gestionado, reabrir, eliminar), Suscriptores (ver y copiar emails).
- El panel NO: sube archivos (imágenes por URL), gestiona miembros ni obras, envía newsletters, borra suscriptores, cambia la contraseña ni edita textos fijos.
- Portadas de artículos: `next/image` solo permite `images.unsplash.com` (`remotePatterns`); otro host da 400 y la imagen no se ve. Profesionales, inmuebles y noticias usan `<img>` y aceptan cualquier link.

## Estado / pendientes
- WhatsApp público **eliminado** (b133cb4). Falta el número nuevo: hay que volver a agregar el canal cuando el usuario lo pase.
- Pendiente del usuario en Netlify (verificar): `CRON_SECRET`, `NEXT_PUBLIC_SENTRY_DSN`. Backups de Neon sin verificar.
- Comparador: falta monitoreo persistente, Ferrocons (headless), La Obra/Maconta vía JSON-LD.
- Deploys: unos minutos de 404 por deploy (posible `force-dynamic` en el layout marketing).
- Próximas prioridades: consolidar Mi Obra con usuarios reales → robustez del comparador → monetización (Mercado Pago) solo con tracción.

## Reglas de trabajo
- Correr `npm run build` (incluye lint + tipos) antes de cada push a `main`; push = deploy a producción.
- No hacer polling de Netlify después del push: el usuario confirma.
- Secretos solo en env vars de Netlify; nunca en git.
- `Permissions-Policy` permite `geolocation=(self)`: lo necesita "Dónde comprar". No volver a `geolocation=()`.
- Mi Obra: toda modificación o borrado va con `{ id, obraId }` (`updateMany`/`deleteMany`), nunca solo por `id`.
- **La `.env` local apunta a Neon de producción.** No correr `db push`, seed ni la app en local sin revisarlo. Para probar o sacar capturas: copia del repo sin esa `.env` + Postgres local + `prisma/seed.ts`.
- No inventar precios ni cifras: solo datos ciertos.
- No sobredimensionar: lo diferido está en `BACKLOG-POST-USUARIOS.md`. Cambios mínimos, sin refactors no pedidos.
- El usuario tiene límite bajo de uso: ser eficiente en tokens.
