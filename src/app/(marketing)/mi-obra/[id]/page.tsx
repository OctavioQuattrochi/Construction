import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Wallet,
  TrendingUp,
  Package,
  BookOpen,
  LayoutDashboard,
  Trash2,
  Plus,
  AlertTriangle,
  HardHat,
  Sparkles,
  Users,
  Eye,
  Mail,
  FileText,
  Ruler,
  Archive,
  DoorOpen,
} from "lucide-react";
import { db } from "@/lib/db";
import { getMemberSession } from "@/lib/member-auth";
import { getObraAccess, listObrasFor } from "@/lib/obra-access";
import {
  obraMetrics,
  currentStage,
  formatSurface,
  projectTypeLabel,
} from "@/lib/obra-metrics";
import { ObraSwitcher } from "@/components/obra/obra-switcher";
import { archiveObra, unarchiveObra, updateObra } from "../actions";
import { formatCurrency, cn } from "@/lib/utils";
import { Field, inputClass, ConfirmSubmit } from "@/components/admin/ui";
import { SubmitButton } from "@/components/ui/loading";
import { BudgetEvolution } from "@/components/obra/budget-evolution";
import { ObraProgressRing } from "@/components/obra/obra-progress-ring";
import { ObraTimeline } from "@/components/obra/obra-timeline";
import { ObraTabs } from "@/components/obra/obra-tabs";
import { ObraStatus } from "@/components/obra/obra-status";
import { RubroChecklist } from "@/components/obra/rubro-checklist";
import { tasksFor } from "@/lib/obra-tasks";
import {
  saveRubro,
  deleteRubro,
  distributeBudget,
  saveMaterial,
  setMaterialAmbiente,
  setMaterialStatus,
  deleteMaterial,
  saveExpense,
  deleteExpense,
  saveLog,
  deleteLog,
  inviteToObra,
  removeFromObra,
} from "../actions";
import { AMBIENTES_SUGERIDOS, cleanAmbiente, groupByAmbiente } from "@/lib/obra-ambientes";

export const metadata: Metadata = {
  title: "Mi obra",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = {
  planificacion: "En planificación",
  ejecucion: "En ejecución",
  pausada: "Pausada",
  terminada: "Terminada",
};
const matStatus: Record<string, { label: string; cls: string }> = {
  necesario: { label: "Necesario", cls: "bg-ink-100 text-ink-600" },
  comprado: { label: "Comprado", cls: "bg-amber-500/15 text-amber-700" },
  recibido: { label: "Recibido", cls: "bg-emerald-50 text-emerald-700" },
};

export default async function ObraPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const member = await getMemberSession();
  if (!member) redirect("/ingresar");
  const { id } = await params;
  const { tab } = await searchParams;

  // Todo en paralelo: Prisma resuelve los `include` uno tras otro, así que
  // pedir cada relación por separado con Promise.all es bastante más rápido.
  const [obraRow, rubros, expenses, materials, logs, participants, adjustments, tasks] =
    await Promise.all([
      db.obra.findUnique({ where: { id } }),
      db.obraRubro.findMany({ where: { obraId: id }, orderBy: { order: "asc" } }),
      db.obraExpense.findMany({ where: { obraId: id }, orderBy: { date: "desc" } }),
      db.obraMaterial.findMany({
        where: { obraId: id },
        orderBy: { createdAt: "desc" },
      }),
      db.obraLog.findMany({ where: { obraId: id }, orderBy: { date: "desc" } }),
      db.obraMember.findMany({
        where: { obraId: id },
        orderBy: { createdAt: "asc" },
      }),
      db.obraAdjustment.findMany({
        where: { obraId: id },
        orderBy: { date: "desc" },
      }),
      db.obraTask.findMany({ where: { obraId: id }, orderBy: { order: "asc" } }),
    ]);
  const obra = obraRow
    ? { ...obraRow, rubros, expenses, materials, logs, participants, adjustments }
    : null;
  if (!obra) notFound();
  const access = await getObraAccess(obra.id, member, obra.memberId);
  if (!access) notFound();
  const canEdit = access.canEdit;

  // Tareas agrupadas por etapa (el checklist).
  const tasksByRubro = new Map<string, typeof tasks>();
  for (const t of tasks) {
    const list = tasksByRubro.get(t.rubroId) ?? [];
    list.push(t);
    tasksByRubro.set(t.rubroId, list);
  }

  // El nombre del rubro sale de los que ya trajimos: evita otra consulta.
  const rubroName = new Map(obra.rubros.map((r) => [r.id, r.name]));

  // --- métricas (fuente única: lib/obra-metrics) ---
  const { presupuesto, gastado, pendiente, avance, gastoPct, alerta } =
    obraMetrics(obra.rubros, obra.expenses);
  const etapaActual = currentStage(obra.rubros);
  const superficie = formatSurface(obra.surfaceM2);
  const moneda = obra.currency;
  const hasAmbientes = obra.materials.some((m) => cleanAmbiente(m.ambiente));
  const ambienteOptions = [
    ...new Set([
      ...obra.materials.map((m) => cleanAmbiente(m.ambiente)).filter((x): x is string => !!x),
      ...AMBIENTES_SUGERIDOS,
    ]),
  ];

  // Para el selector: las otras obras del usuario (propias + invitadas).
  const misObras = await listObrasFor(member);

  return (
    <article className="pb-24 pt-28 md:pt-32">
      <div className="container-x">
        <Link
          href="/mi-obra"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-900"
        >
          <ArrowLeft className="h-4 w-4" /> Mis obras
        </Link>

        {/* Encabezado tipo tablero */}
        <div className="mt-4 overflow-hidden rounded-3xl bg-ink-950 text-white shadow-elevated">
          <div className="relative p-6 md:p-8">
            <div className="pointer-events-none absolute inset-0 bg-grid-light bg-[size:56px_56px] opacity-[0.12]" />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
                  <HardHat className="h-4 w-4" /> Mi obra
                </p>
                <h1 className="mt-2 font-display text-3xl font-bold md:text-4xl">
                  {obra.name}
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-concrete-300">
                  {superficie && (
                    <span className="flex items-center gap-1">
                      <Ruler className="h-4 w-4 text-amber-400" /> {superficie}
                    </span>
                  )}
                  {obra.location && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-4 w-4 text-amber-400" /> {obra.location}
                    </span>
                  )}
                  {obra.projectType && (
                    <span>{projectTypeLabel[obra.projectType]}</span>
                  )}
                  {obra.startDate && (
                    <span>Inicio {obra.startDate.toLocaleDateString("es-AR")}</span>
                  )}
                  {obra.estimatedEnd && (
                    <span>· Entrega estimada {obra.estimatedEnd.toLocaleDateString("es-AR")}</span>
                  )}
                </p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
                <ObraSwitcher
                  current={{ id: obra.id, name: obra.name }}
                  obras={misObras.map((o) => ({
                    id: o.id,
                    name: o.name,
                    location: o.location,
                  }))}
                />
                <Link
                  href={`/mi-obra/${obra.id}/informe`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20"
                >
                  <FileText className="h-4 w-4" /> Informe PDF
                </Link>
                <ObraStatus obraId={obra.id} status={obra.status} canEdit={canEdit} />
              </div>
            </div>

            {/* Resumen numérico: lo que el usuario quiere ver de un vistazo */}
            <div className="relative mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-white/10 pt-5 sm:grid-cols-4">
              <HeadStat label="Avance" value={`${avance}%`} accent />
              <HeadStat
                label="Presupuesto"
                value={formatCurrency(presupuesto, moneda)}
              />
              <HeadStat label="Gastado" value={formatCurrency(gastado, moneda)} />
              <HeadStat label="Etapa actual" value={etapaActual} />
            </div>

            {/* Barras de avance vs gasto */}
            <div className="relative mt-6 grid gap-5 sm:grid-cols-2">
              <MiniBar
                label="Avance de obra"
                pct={avance}
                value={`${avance}%`}
                barClass="bg-amber-500"
              />
              <MiniBar
                label="Presupuesto ejecutado"
                pct={Math.min(100, gastoPct)}
                value={`${formatCurrency(gastado, moneda)} de ${formatCurrency(presupuesto, moneda)}`}
                barClass={alerta ? "bg-red-500" : "bg-emerald-500"}
              />
            </div>
          </div>
        </div>

        {/* Obra archivada: queda claro que está guardada, no activa */}
        {obra.archivedAt && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-ink-700">
              <Archive className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong className="font-semibold text-ink-900">
                  Obra archivada
                </strong>{" "}
                el {obra.archivedAt.toLocaleDateString("es-AR")}. Se conserva
                completa: podés seguir consultándola o restaurarla.
              </span>
            </p>
            {access.canManage && (
              <form action={unarchiveObra} className="shrink-0">
                <input type="hidden" name="id" value={obra.id} />
                <SubmitButton
                  pendingText="Restaurando…"
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-800"
                >
                  Restaurar obra
                </SubmitButton>
              </form>
            )}
          </div>
        )}

        {/* Aviso de sólo lectura para el invitado que mira */}
        {!canEdit && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-ink-200 bg-concrete-50 px-4 py-3 text-sm text-ink-600">
            <Eye className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
            <p>
              Estás viendo esta obra como invitado. El avance y los gastos los
              carga quien la administra — vos podés seguirla en todo momento.
            </p>
          </div>
        )}

        <ObraTabs
          obraId={obra.id}
          initial={tab}
          panels={{
          resumen: (
          <div className="mt-6 space-y-6">
            {/* Anillo de avance + métricas */}
            <div className="flex flex-col items-center gap-8 rounded-3xl border border-ink-100 bg-white p-8 shadow-soft md:flex-row md:items-center md:justify-center md:gap-14">
              <ObraProgressRing pct={avance} />
              <div className="w-full max-w-sm space-y-4">
                {obra.rubros.filter((r) => r.progress > 0 && r.progress < 100).slice(0, 3).map((r) => (
                  <div key={r.id}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-ink-600">{r.name}</span>
                      <span className="font-semibold text-ink-900">{r.progress}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100">
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${r.progress}%` }} />
                    </div>
                  </div>
                ))}
                <p className="text-sm text-ink-500">
                  {obra.rubros.filter((r) => r.progress === 100).length} de {obra.rubros.length} etapas terminadas
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Stat label="Presupuesto" value={formatCurrency(presupuesto, moneda)} hint="suma de etapas" />
              <Stat
                label="Gastado"
                value={formatCurrency(gastado, moneda)}
                hint={`${gastoPct}% del presupuesto`}
              />
              <Stat label="Avance de obra" value={`${avance}%`} accent hint="ponderado por etapa" />
            </div>

            {alerta && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-500/10 p-5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold text-ink-900">
                    Estás gastando más rápido de lo que avanzás
                  </p>
                  <p className="mt-1 text-sm text-ink-600">
                    Llevás gastado el <strong>{gastoPct}%</strong> del presupuesto y el
                    avance declarado es del <strong>{avance}%</strong>. Revisá si falta
                    cargar avance o si hay un desvío de costos.
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <Panel title="Avance por etapa">
                {obra.rubros.slice(0, 6).map((r) => (
                  <div key={r.id} className="py-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-ink-700">{r.name}</span>
                      <span className="font-medium text-ink-900">{r.progress}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          r.progress === 100 ? "bg-emerald-500" : "bg-amber-500"
                        )}
                        style={{ width: `${r.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </Panel>

              <Panel title="Últimos movimientos">
                {obra.expenses.length === 0 ? (
                  <p className="py-3 text-sm text-ink-400">Sin gastos registrados.</p>
                ) : (
                  obra.expenses.slice(0, 6).map((e) => (
                    <div key={e.id} className="flex items-center justify-between py-2 text-sm">
                      <div className="min-w-0">
                        <p className="truncate text-ink-700">{e.description}</p>
                        <p className="text-xs text-ink-400">
                          {e.date.toLocaleDateString("es-AR")}
                          {e.rubroId ? ` · ${rubroName.get(e.rubroId) ?? ""}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-medium text-ink-900">
                        {formatCurrency(e.amount, moneda)}
                      </span>
                    </div>
                  ))
                )}
              </Panel>
            </div>

            {/* Datos de la obra: identidad + archivar. Sólo quien administra. */}
            {access.canManage && !obra.archivedAt && (
              <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
                <h3 className="font-display font-semibold text-ink-900">
                  Datos de la obra
                </h3>
                <p className="mt-1 text-sm text-ink-500">
                  Qué estás construyendo. Se usa en el encabezado y en el informe.
                </p>
                <form action={updateObra} className="mt-5 grid gap-4 sm:grid-cols-2">
                  <input type="hidden" name="id" value={obra.id} />
                  <Field label="Nombre de la obra">
                    <input
                      name="name"
                      required
                      defaultValue={obra.name}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Ubicación">
                    <input
                      name="location"
                      defaultValue={obra.location ?? ""}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Tipo de obra">
                    <select
                      name="projectType"
                      className={inputClass}
                      defaultValue={obra.projectType ?? "obra_nueva"}
                    >
                      <option value="obra_nueva">Obra nueva</option>
                      <option value="ampliacion">Ampliación</option>
                      <option value="refaccion">Refacción</option>
                    </select>
                  </Field>
                  <Field label="Superficie" hint="En m².">
                    <input
                      name="surfaceM2"
                      type="number"
                      min={0}
                      step="0.01"
                      defaultValue={obra.surfaceM2 ?? ""}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Moneda">
                    <select
                      name="currency"
                      className={inputClass}
                      defaultValue={obra.currency}
                    >
                      <option value="ARS">Pesos (ARS)</option>
                      <option value="USD">Dólares (USD)</option>
                    </select>
                  </Field>
                  <Field label="Estado">
                    <select
                      name="status"
                      className={inputClass}
                      defaultValue={obra.status}
                    >
                      <option value="planificacion">En planificación</option>
                      <option value="ejecucion">En ejecución</option>
                      <option value="pausada">Pausada</option>
                      <option value="terminada">Terminada</option>
                    </select>
                  </Field>
                  <Field label="Inicio">
                    <input
                      name="startDate"
                      type="date"
                      defaultValue={
                        obra.startDate
                          ? obra.startDate.toISOString().slice(0, 10)
                          : ""
                      }
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Entrega estimada">
                    <input
                      name="estimatedEnd"
                      type="date"
                      defaultValue={
                        obra.estimatedEnd
                          ? obra.estimatedEnd.toISOString().slice(0, 10)
                          : ""
                      }
                      className={inputClass}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <SubmitButton
                      pendingText="Guardando…"
                      className="rounded-xl bg-ink-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-800"
                    >
                      Guardar cambios
                    </SubmitButton>
                  </div>
                </form>

                <form
                  action={archiveObra}
                  className="mt-6 flex flex-col gap-3 border-t border-ink-100 pt-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <input type="hidden" name="id" value={obra.id} />
                  <p className="text-sm text-ink-500">
                    Archivar guarda la obra completa y la saca del listado activo.
                    Podés restaurarla cuando quieras.
                  </p>
                  <SubmitButton
                    pendingText="Archivando…"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-medium text-ink-700 hover:border-ink-400"
                  >
                    <Archive className="h-4 w-4" /> Archivar obra
                  </SubmitButton>
                </form>
              </div>
            )}
          </div>
          ),

          avance: (
          <div className="mt-6 space-y-3">
            {/* Atajo: cargar un solo número y repartirlo con los % típicos de obra */}
            {canEdit && (
            <form
              action={distributeBudget}
              className="flex flex-wrap items-end gap-3 rounded-2xl border border-amber-200 bg-amber-500/10 p-4"
            >
              <input type="hidden" name="obraId" value={obra.id} />
              <div className="min-w-[12rem] flex-1">
                <Field
                  label="¿Cuánto pensás invertir en total?"
                  hint={
                    presupuesto > 0
                      ? `Hoy tenés ${formatCurrency(presupuesto, moneda)} repartidos. Al confirmar se reemplaza el monto de cada etapa de abajo.`
                      : "Se completa el presupuesto de cada etapa de abajo con los porcentajes típicos de una obra."
                  }
                >
                  <input
                    name="total"
                    type="number"
                    step="1000"
                    placeholder="50000000"
                    className={inputClass}
                  />
                </Field>
              </div>
              <SubmitButton
                pendingText="Repartiendo…"
                className="rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-ink-800"
              >
                <Sparkles className="h-4 w-4 text-amber-400" /> Repartir por etapa
              </SubmitButton>
            </form>
            )}

            {obra.rubros.map((r) => (
              <div
                // El valor va en la key: los inputs no controlados no refrescan
                // su defaultValue al re-renderizar, hay que remontarlos.
                key={`${r.id}-${r.budgeted}-${r.progress}`}
                className="relative overflow-hidden rounded-2xl border border-ink-100 bg-white p-4 shadow-soft"
              >
                {/* Barra de avance de fondo */}
                <div className="absolute inset-x-0 top-0 h-1 bg-ink-100">
                  <div
                    className={cn(
                      "h-full transition-all",
                      r.progress === 100 ? "bg-emerald-500" : "bg-amber-500"
                    )}
                    style={{ width: `${r.progress}%` }}
                  />
                </div>
                <form action={saveRubro} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="obraId" value={obra.id} />
                <input type="hidden" name="id" value={r.id} />
                <div className="min-w-[10rem] flex-1">
                  <Field
                    label="Etapa"
                    hint={
                      presupuesto > 0
                        ? `${((r.budgeted / presupuesto) * 100).toFixed(1)}% del presupuesto`
                        : undefined
                    }
                  >
                    <input name="name" defaultValue={r.name} className={inputClass} />
                  </Field>
                </div>
                <div className="w-40">
                  <Field label="Presupuesto">
                    <input
                      name="budgeted"
                      type="number"
                      step="0.01"
                      defaultValue={r.budgeted}
                      className={inputClass}
                    />
                  </Field>
                </div>
                <div className="w-28">
                  <Field
                    label="Avance %"
                    hint={
                      (tasksByRubro.get(r.id)?.length ?? 0) > 0
                        ? "sale del checklist"
                        : undefined
                    }
                  >
                    <input
                      name="progress"
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={r.progress}
                      readOnly={(tasksByRubro.get(r.id)?.length ?? 0) > 0}
                      className={cn(
                        inputClass,
                        (tasksByRubro.get(r.id)?.length ?? 0) > 0 &&
                          "bg-ink-50 text-ink-500"
                      )}
                    />
                  </Field>
                </div>
                <SubmitButton
                  pendingText="Guardando…"
                  className="rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-ink-800"
                >
                  Guardar
                </SubmitButton>
                <ConfirmSubmit
                  message={`¿Eliminar la etapa “${r.name}”?`}
                  formAction={deleteRubro}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </ConfirmSubmit>
                </form>
                <RubroChecklist
                  obraId={obra.id}
                  rubroId={r.id}
                  rubroName={r.name}
                  tasks={tasksByRubro.get(r.id) ?? []}
                  hasTemplate={tasksFor(r.name).length > 0}
                  canEdit={canEdit}
                />
              </div>
            ))}

            {canEdit && (
            <form
              action={saveRubro}
              className="flex flex-wrap items-end gap-3 rounded-2xl border border-dashed border-ink-200 bg-white p-4"
            >
              <input type="hidden" name="obraId" value={obra.id} />
              <div className="min-w-[10rem] flex-1">
                <Field label="Nueva etapa">
                  <input name="name" required placeholder="Ej: Piscina" className={inputClass} />
                </Field>
              </div>
              <div className="w-40">
                <Field label="Presupuesto">
                  <input name="budgeted" type="number" step="0.01" defaultValue={0} className={inputClass} />
                </Field>
              </div>
              <SubmitButton
                pendingText="Agregando…"
                className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-ink-950 hover:bg-amber-600"
              >
                <Plus className="h-4 w-4" /> Agregar
              </SubmitButton>
            </form>
            )}
          </div>
          ),

          dinero: (
          <div className="mt-6 space-y-6">
            <BudgetEvolution
              obraId={obra.id}
              baselineTotal={obra.baselineTotal}
              baselineAt={obra.baselineAt}
              baselineUsdRate={obra.baselineUsdRate}
              currentBudget={presupuesto}
              adjustments={obra.adjustments}
              gastado={gastado}
              canEdit={canEdit}
              canApprove={access.canManage}
            />
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div>
              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <Stat label="Presupuesto" value={formatCurrency(presupuesto, moneda)} />
                <Stat label="Gastado" value={formatCurrency(gastado, moneda)} />
                <Stat label="Pendiente" value={formatCurrency(pendiente, moneda)} accent />
              </div>
              {obra.expenses.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center text-sm text-ink-400">
                  Todavía no registraste gastos.
                </p>
              ) : (
                <div className="divide-y divide-ink-50 overflow-hidden rounded-2xl border border-ink-100 bg-white">
                  {obra.expenses.map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink-900">{e.description}</p>
                        <p className="text-xs text-ink-400">
                          {e.date.toLocaleDateString("es-AR")}
                          {e.rubroId ? ` · ${rubroName.get(e.rubroId) ?? ""}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-semibold text-ink-900">
                        {formatCurrency(e.amount, moneda)}
                      </span>
                      <form action={deleteExpense}>
                        <input type="hidden" name="obraId" value={obra.id} />
                        <input type="hidden" name="id" value={e.id} />
                        <ConfirmSubmit message="¿Eliminar este gasto?">
                          <Trash2 className="h-3.5 w-3.5" />
                        </ConfirmSubmit>
                      </form>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canEdit && (
            <form
              action={saveExpense}
              className="h-fit space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft lg:sticky lg:top-24"
            >
              <input type="hidden" name="obraId" value={obra.id} />
              <h2 className="font-display font-semibold text-ink-900">Registrar gasto</h2>
              <Field label="Descripción">
                <input name="description" required placeholder="Pago albañil" className={inputClass} />
              </Field>
              <Field label="Importe">
                <input name="amount" type="number" step="0.01" required className={inputClass} />
              </Field>
              <Field label="Etapa" hint="Opcional.">
                <select name="rubroId" className={inputClass} defaultValue="">
                  <option value="">Sin asignar</option>
                  {obra.rubros.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Fecha">
                <input name="date" type="date" className={inputClass} />
              </Field>
              <SubmitButton
                pendingText="Registrando…"
                className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-ink-950 hover:bg-amber-600"
              >
                Registrar
              </SubmitButton>
            </form>
            )}
          </div>
          </div>
          ),

          materiales: (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <datalist id="ambientes-obra">
              {ambienteOptions.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
            <div>
              {obra.materials.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center">
                  <p className="text-sm text-ink-500">
                    Todavía no cargaste materiales.
                  </p>
                  <Link
                    href="/calculadoras"
                    className="mt-2 inline-block text-sm font-medium text-amber-600 hover:underline"
                  >
                    Calcular materiales →
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupByAmbiente(obra.materials).map((g) => (
                    <div
                      key={g.name ?? "_sin"}
                      className="overflow-hidden rounded-2xl border border-ink-100 bg-white"
                    >
                      {hasAmbientes && (
                        <div className="flex items-center justify-between gap-3 border-b border-ink-100 bg-concrete-50 px-4 py-2.5">
                          <p className="font-display text-sm font-semibold text-ink-900">
                            {g.name ?? "Sin ambiente"}{" "}
                            <span className="font-sans font-normal text-ink-400">· {g.items.length}</span>
                          </p>
                          {g.subtotal > 0 && (
                            <p className="text-sm font-semibold text-ink-700">
                              {formatCurrency(g.subtotal, moneda)}
                            </p>
                          )}
                        </div>
                      )}
                      <div className="divide-y divide-ink-50">
                  {g.items.map((mat) => {
                    const st = matStatus[mat.status] ?? matStatus.necesario;
                    const next =
                      mat.status === "necesario"
                        ? "comprado"
                        : mat.status === "comprado"
                          ? "recibido"
                          : "necesario";
                    return (
                      <div key={mat.id} className="flex items-center gap-3 p-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-ink-900">{mat.label}</p>
                          <p className="text-xs text-ink-400">
                            {mat.qty} {mat.unit ?? ""}
                            {mat.unitPrice ? ` · ${formatCurrency(mat.unitPrice, moneda)} c/u` : ""}
                            {mat.store ? ` · ${mat.store}` : ""}
                          </p>
                        </div>
                        <form action={setMaterialStatus}>
                          <input type="hidden" name="obraId" value={obra.id} />
                          <input type="hidden" name="id" value={mat.id} />
                          <input type="hidden" name="status" value={next} />
                          <button
                            type="submit"
                            className={cn(
                              "rounded-full px-3 py-1 text-xs font-semibold transition-opacity hover:opacity-80",
                              st.cls
                            )}
                            title="Cambiar estado"
                          >
                            {st.label}
                          </button>
                        </form>
                        {canEdit && (
                          <details className="relative">
                            <summary
                              className="flex cursor-pointer list-none items-center rounded-full p-1.5 text-ink-400 hover:bg-ink-50 hover:text-ink-700"
                              title="Asignar ambiente"
                            >
                              <DoorOpen className="h-3.5 w-3.5" />
                            </summary>
                            <form
                              action={setMaterialAmbiente}
                              className="absolute right-0 z-10 mt-1 flex w-60 gap-1.5 rounded-xl border border-ink-100 bg-white p-2 shadow-elevated"
                            >
                              <input type="hidden" name="obraId" value={obra.id} />
                              <input type="hidden" name="id" value={mat.id} />
                              <input
                                name="ambiente"
                                list="ambientes-obra"
                                maxLength={60}
                                defaultValue={mat.ambiente ?? ""}
                                placeholder="Ej: Baño de arriba"
                                aria-label="Ambiente"
                                className="min-w-0 flex-1 rounded-lg border border-ink-200 px-2 py-1 text-sm outline-none focus:border-amber-500"
                              />
                              <button type="submit" className="rounded-lg bg-amber-500 px-2.5 text-sm font-semibold text-ink-950">
                                OK
                              </button>
                            </form>
                          </details>
                        )}
                        <form action={deleteMaterial}>
                          <input type="hidden" name="obraId" value={obra.id} />
                          <input type="hidden" name="id" value={mat.id} />
                          <ConfirmSubmit message="¿Quitar este material?">
                            <Trash2 className="h-3.5 w-3.5" />
                          </ConfirmSubmit>
                        </form>
                      </div>
                    );
                  })}
                      </div>
                    </div>
                  ))}
                  <Link
                    href={`/donde-comprar?obra=${obra.id}#presupuesto`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-ink-800 hover:border-amber-400"
                  >
                    <span>Pedí presupuesto de esta lista a comercios de tu zona</span>
                    <span className="text-amber-600">→</span>
                  </Link>
                </div>
              )}
            </div>

            {canEdit && (
            <form
              action={saveMaterial}
              className="h-fit space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft lg:sticky lg:top-24"
            >
              <input type="hidden" name="obraId" value={obra.id} />
              <h2 className="font-display font-semibold text-ink-900">Agregar material</h2>
              <Field label="Material">
                <input name="label" required placeholder="Cemento 50 kg" className={inputClass} />
              </Field>
              <Field label="Ambiente" hint="Opcional. Ej: Cocina, Baño de arriba.">
                <input name="ambiente" list="ambientes-obra" maxLength={60} className={inputClass} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Cantidad">
                  <input name="qty" type="number" step="0.01" defaultValue={1} className={inputClass} />
                </Field>
                <Field label="Unidad">
                  <input name="unit" placeholder="bolsa" className={inputClass} />
                </Field>
              </div>
              <Field label="Precio unitario" hint="Opcional.">
                <input name="unitPrice" type="number" step="0.01" className={inputClass} />
              </Field>
              <SubmitButton
                pendingText="Agregando…"
                className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-ink-950 hover:bg-amber-600"
              >
                Agregar
              </SubmitButton>
              <p className="text-xs text-ink-400">
                También podés mandarlos directo desde las{" "}
                <Link href="/calculadoras" className="font-medium text-amber-600 hover:underline">
                  calculadoras
                </Link>
                .
              </p>
            </form>
            )}
          </div>
          ),

          libro: (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div className="space-y-4">
              {/* Historia de la obra: lo que el propietario quiere ver */}
              <ObraTimeline entries={obra.logs} />

              {canEdit && obra.logs.length > 0 && (
                <details className="group rounded-2xl border border-ink-100 bg-white">
                  <summary className="cursor-pointer list-none px-5 py-3 text-sm font-medium text-ink-500">
                    Administrar entradas
                  </summary>
                  <div className="space-y-3 border-t border-ink-100 p-4">
              {obra.logs.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center text-sm text-ink-400">
                  Todavía no hay entradas. Registrá qué se hizo cada día.
                </p>
              ) : (
                obra.logs.map((l) => (
                  <div
                    key={l.id}
                    className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft"
                  >
                    {l.photo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.photo} alt="" className="aspect-video w-full object-cover" />
                    )}
                    <div className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="text-xs text-amber-600">
                          {l.date.toLocaleDateString("es-AR")}
                        </p>
                        <p className="font-display font-semibold text-ink-900">{l.title}</p>
                        {l.note && (
                          <p className="mt-1 whitespace-pre-line text-sm text-ink-500">{l.note}</p>
                        )}
                      </div>
                      <form action={deleteLog}>
                        <input type="hidden" name="obraId" value={obra.id} />
                        <input type="hidden" name="id" value={l.id} />
                        <ConfirmSubmit message="¿Eliminar esta entrada?">
                          <Trash2 className="h-3.5 w-3.5" />
                        </ConfirmSubmit>
                      </form>
                    </div>
                  </div>
                ))
              )}
                  </div>
                </details>
              )}
            </div>

            {canEdit && (
            <form
              action={saveLog}
              className="h-fit space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft lg:sticky lg:top-24"
            >
              <input type="hidden" name="obraId" value={obra.id} />
              <h2 className="font-display font-semibold text-ink-900">Nueva entrada</h2>
              <Field label="Qué se hizo">
                <input name="title" required placeholder="Se levantó el muro norte" className={inputClass} />
              </Field>
              <Field label="Observaciones" hint="Opcional.">
                <textarea name="note" rows={3} className={inputClass} />
              </Field>
              <Field label="Foto (URL)" hint="Opcional.">
                <input name="photo" placeholder="https://…" className={inputClass} />
              </Field>
              <Field label="Fecha">
                <input name="date" type="date" className={inputClass} />
              </Field>
              <SubmitButton
                pendingText="Registrando…"
                className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-ink-950 hover:bg-amber-600"
              >
                Registrar
              </SubmitButton>
            </form>
            )}
          </div>
          ),

          gente: (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div className="space-y-3">
              {/* Creador */}
              <div className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-900 text-sm font-bold text-amber-400">
                  {member.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-900">
                    {access.role === "admin" ? `${member.name} (vos)` : "Creador de la obra"}
                  </p>
                  <p className="text-xs text-ink-400">Administra la obra</p>
                </div>
                <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700">
                  Administrador
                </span>
              </div>

              {obra.participants.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-100 text-ink-500">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink-900">
                      {p.name || p.email}
                    </p>
                    {p.name && <p className="truncate text-xs text-ink-400">{p.email}</p>}
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold",
                      p.role === "editor"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-ink-100 text-ink-600"
                    )}
                  >
                    {p.role === "editor" ? "Carga avance" : "Sólo mira"}
                  </span>
                  {access.canManage && (
                    <form action={removeFromObra}>
                      <input type="hidden" name="obraId" value={obra.id} />
                      <input type="hidden" name="id" value={p.id} />
                      <ConfirmSubmit message={`¿Quitar a ${p.name || p.email} de la obra?`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </ConfirmSubmit>
                    </form>
                  )}
                </div>
              ))}

              {obra.participants.length === 0 && (
                <p className="rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center text-sm text-ink-400">
                  Todavía no invitaste a nadie a esta obra.
                </p>
              )}
            </div>

            {access.canManage && (
              <form
                action={inviteToObra}
                className="h-fit space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft lg:sticky lg:top-24"
              >
                <input type="hidden" name="obraId" value={obra.id} />
                <h2 className="font-display font-semibold text-ink-900">Invitar a la obra</h2>
                <p className="text-sm text-ink-500">
                  Compartila con el profesional a cargo o con el propietario. Si
                  todavía no tiene cuenta, al registrarse con ese email entra
                  automáticamente.
                </p>
                <Field label="Email">
                  <input name="email" type="email" required placeholder="arquitecto@estudio.com" className={inputClass} />
                </Field>
                <Field label="Nombre" hint="Opcional, para identificarlo.">
                  <input name="name" placeholder="Arq. Juan Pérez" className={inputClass} />
                </Field>
                <Field label="¿Qué puede hacer?">
                  <select name="role" className={inputClass} defaultValue="viewer">
                    <option value="viewer">Sólo mirar (propietario / cliente)</option>
                    <option value="editor">Cargar avance y gastos (profesional)</option>
                  </select>
                </Field>
                <SubmitButton
                  pendingText="Invitando…"
                  className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-ink-950 hover:bg-amber-600"
                >
                  Invitar
                </SubmitButton>
              </form>
            )}
          </div>
          ),
        }}
        />
      </div>
    </article>
  );
}

function MiniBar({
  label,
  pct,
  value,
  barClass,
}: {
  label: string;
  pct: number;
  value: string;
  barClass: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-wide text-concrete-400">
          {label}
        </span>
        <span className="text-sm font-semibold text-white">{value}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full transition-all", barClass)}
          style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-soft">
      <p className="text-xs uppercase tracking-wide text-ink-400">{label}</p>
      <p
        className={cn(
          "mt-1 font-display text-2xl font-bold",
          accent ? "text-amber-600" : "text-ink-900"
        )}
      >
        {value}
      </p>
      {hint && <p className="text-xs text-ink-400">{hint}</p>}
    </div>
  );
}

function Panel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-soft">
      <div className="mb-2">
        <h3 className="font-display font-semibold text-ink-900">{title}</h3>
      </div>
      <div className="divide-y divide-ink-50">{children}</div>
    </div>
  );
}

/** Métrica del encabezado oscuro del tablero. */
function HeadStat({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[0.7rem] font-medium uppercase tracking-wider text-concrete-400">
        {label}
      </p>
      <p
        className={`mt-0.5 truncate font-display text-[0.95rem] font-bold sm:text-lg md:text-xl ${
          accent ? "text-amber-400" : "text-white"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
