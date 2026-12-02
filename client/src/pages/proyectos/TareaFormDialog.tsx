import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { EmpleadoSearchSelect } from '@/components/empleados/EmpleadoSearchSelect'
import { TareaTagsInput } from '@/components/proyectos/TareaTagsInput'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { fetchEmpleados } from '@/lib/api/empleados'
import { diasEntre, finDesdeDuracion, hoyIso, isoDia } from '@/lib/fechasTarea'
import { collectTagsFromTareas } from '@/lib/tareaTags'
import { ESTADOS_BASE, fetchTareaEstados, type TareaEstadoDef } from '@/lib/tareaBoardPrefs'
import { cn } from '@/lib/utils'
import type { EmpleadoDoc } from '@/types/empleado'
import type { Tarea, TareaPrioridad } from '@/types/tarea'

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'

type FormState = {
  nombre: string
  descripcion: string
  responsable: string
  responsable_id: string
  fecha_inicio: string
  fecha_fin: string
  duracion_dias: string
  estado: string
  prioridad: TareaPrioridad | ''
  monto_asignado: string
  monto_ejecutado: string
  porcentaje: string
  depende_de_ids: string[]
  tags: string[]
  fase: string
}

/**
 * Valores iniciales de una tarea nueva: inicia con el proyecto y, por defecto,
 * termina con él (si el fin del proyecto no es anterior al inicio).
 */
function emptyForm(
  inicioProyecto?: string | null,
  finProyecto?: string | null,
  fases: number[] = [],
): FormState {
  const fecha_inicio = isoDia(inicioProyecto) || hoyIso()
  const finProy = isoDia(finProyecto)
  const fecha_fin = finProy && finProy >= fecha_inicio ? finProy : finDesdeDuracion(fecha_inicio, 5)
  return {
    nombre: '',
    descripcion: '',
    responsable: '',
    responsable_id: '',
    fecha_inicio,
    fecha_fin,
    duracion_dias: String(Math.max(1, diasEntre(fecha_inicio, fecha_fin))),
    estado: 'Pendiente',
    prioridad: 'Media',
    monto_asignado: '',
    monto_ejecutado: '',
    porcentaje: '0',
    depende_de_ids: [],
    tags: [],
    fase: fases.length === 1 ? String(fases[0]) : '',
  }
}

function duracionDeTarea(t: Tarea): string {
  const inicio = t.fecha_inicio ? t.fecha_inicio.slice(0, 10) : ''
  const fin = t.fecha_fin ? t.fecha_fin.slice(0, 10) : ''
  if (inicio && fin) {
    const dias = diasEntre(inicio, fin)
    if (dias >= 1) return String(dias)
  }
  if (t.duracion_dias != null && t.duracion_dias >= 1) return String(t.duracion_dias)
  return ''
}

function fromTarea(t: Tarea, fases: number[] = []): FormState {
  return {
    nombre: t.nombre,
    descripcion: t.descripcion ?? '',
    responsable: t.responsable ?? '',
    responsable_id: t.responsable_id ?? '',
    fecha_inicio: t.fecha_inicio ? t.fecha_inicio.slice(0, 10) : '',
    fecha_fin: t.fecha_fin ? t.fecha_fin.slice(0, 10) : '',
    duracion_dias: duracionDeTarea(t),
    estado: t.estado,
    prioridad: t.prioridad ?? '',
    monto_asignado:
      t.monto_asignado != null && Number.isFinite(t.monto_asignado) ? String(t.monto_asignado) : '',
    monto_ejecutado:
      t.monto_ejecutado != null && Number.isFinite(t.monto_ejecutado) ? String(t.monto_ejecutado) : '',
    porcentaje: String(t.porcentaje ?? 0),
    depende_de_ids: [...(t.depende_de_ids ?? [])],
    tags: [...(t.tags ?? [])],
    fase: t.fase != null ? String(t.fase) : fases.length === 1 ? String(fases[0]) : '',
  }
}

function parseMonto(raw: string): number | null {
  const t = raw.trim().replace(/,/g, '')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  proyectoId: string
  proyectoEje: string
  /** Fecha de arranque del proyecto. Las tareas nuevas inician aquí. */
  proyectoInicio?: string | null
  /** Fecha fin del proyecto. Es el fin por defecto de las tareas nuevas. */
  proyectoFin?: string | null
  /** Fases del proyecto. La tarea se asigna a una de ellas. */
  fasesProyecto?: number[]
  editing: Tarea | null
  tareasProyecto: Tarea[]
  /** Empleados del equipo del proyecto. La asignación solo ofrece esta lista. */
  equipoEmpleadoIds: string[]
  onSave: (payload: Record<string, unknown>) => Promise<void>
}

export function TareaFormDialog({
  open,
  onOpenChange,
  proyectoId,
  proyectoEje,
  proyectoInicio,
  proyectoFin,
  fasesProyecto = [],
  editing,
  tareasProyecto,
  equipoEmpleadoIds,
  onSave,
}: Props) {
  const [form, setForm] = useState<FormState>(() =>
    editing ? fromTarea(editing, fasesProyecto) : emptyForm(proyectoInicio, proyectoFin, fasesProyecto),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [masOpciones, setMasOpciones] = useState(false)
  const [empleados, setEmpleados] = useState<EmpleadoDoc[]>([])
  const [estados, setEstados] = useState<TareaEstadoDef[]>(ESTADOS_BASE)
  const isEdit = Boolean(editing)

  useEffect(() => {
    if (!open) return
    void fetchTareaEstados().then(setEstados).catch(() => setEstados(ESTADOS_BASE))
  }, [open])

  const candidatasDependencia = useMemo(
    () => tareasProyecto
      .filter((t) => t._id !== editing?._id)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [tareasProyecto, editing?._id],
  )

  const tagSugerencias = useMemo(
    () => collectTagsFromTareas(tareasProyecto),
    [tareasProyecto],
  )

  function toggleDependencia(id: string) {
    setForm((s) => {
      const set = new Set(s.depende_de_ids)
      if (set.has(id)) set.delete(id)
      else set.add(id)
      return { ...s, depende_de_ids: [...set] }
    })
  }

  const fasesKey = fasesProyecto.join(',')
  useEffect(() => {
    if (!open) return
    setForm(editing ? fromTarea(editing, fasesProyecto) : emptyForm(proyectoInicio, proyectoFin, fasesProyecto))
    setError(null)
    setMasOpciones(false)
    // fasesKey evita reiniciar el formulario si el padre recrea el arreglo de fases.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, proyectoInicio, proyectoFin, fasesKey])

  useEffect(() => {
    let alive = true
    fetchEmpleados({ activo: true })
      .then((list) => { if (alive) setEmpleados(list) })
      .catch(() => { if (alive) setEmpleados([]) })
    return () => { alive = false }
  }, [])

  /** Si el empleado actual (por nombre) no está en la lista activa, lo agregamos
   * como opción para no perderlo al buscar. */
  const empleadosConLegacy = useMemo(() => {
    const ids = new Set(equipoEmpleadoIds)
    const list = empleados.filter((e) => ids.has(String(e._id)))
    if (form.responsable_id && !list.some((e) => String(e._id) === form.responsable_id)) {
      const actual = empleados.find((e) => String(e._id) === form.responsable_id)
      if (actual) list.unshift(actual)
    }
    if (form.responsable && !list.some((e) =>
      String(e._id) === form.responsable_id || e.nombre === form.responsable,
    )) {
      list.unshift({
        _id: `__legacy__:${form.responsable}`,
        codigo: '',
        nombre: form.responsable,
        activo: false,
      } as EmpleadoDoc)
    }
    return list
  }, [empleados, equipoEmpleadoIds, form.responsable, form.responsable_id])

  function handleResponsableChange(next: { responsable: string; responsable_id: string }) {
    setForm((s) => ({
      ...s,
      responsable: next.responsable,
      responsable_id: next.responsable_id,
    }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.nombre.trim()) return
    if (!isEdit && !form.responsable_id && !form.responsable.trim()) {
      setError('Indica quién es el responsable.')
      return
    }
    if (!isEdit && !form.fecha_fin.trim()) {
      setError('Indica la fecha fin.')
      return
    }
    if (fasesProyecto.length > 0 && !form.fase) {
      setError('Elige la fase de esta tarea.')
      return
    }
    if (form.fecha_inicio && form.fecha_fin && form.fecha_fin < form.fecha_inicio) {
      setError('La fecha fin no puede ser anterior al inicio.')
      return
    }
    setSaving(true)
    try {
      const o: Record<string, unknown> = {
        proyecto_id: proyectoId,
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim() || undefined,
        responsable: form.responsable.trim() || undefined,
        responsable_id: form.responsable_id || null,
        estado: form.estado,
        prioridad: form.prioridad || null,
        porcentaje: Number(form.porcentaje) || 0,
        monto_asignado: parseMonto(form.monto_asignado),
        monto_ejecutado: parseMonto(form.monto_ejecutado),
        eje: proyectoEje,
        depende_de_ids: form.depende_de_ids,
        tags: form.tags,
        fase: form.fase ? Number(form.fase) : null,
        duracion_dias: (() => {
          const n = Math.floor(Number(form.duracion_dias))
          return Number.isFinite(n) && n >= 1 ? n : null
        })(),
      }
      o.fecha_inicio = form.fecha_inicio.trim()
        ? new Date(`${form.fecha_inicio.trim()}T12:00:00`)
        : null
      o.fecha_fin = form.fecha_fin.trim()
        ? new Date(`${form.fecha_fin.trim()}T12:00:00`)
        : null
      await onSave(o)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar tarea')
    } finally {
      setSaving(false)
    }
  }

  const opcionesActivas =
    (form.descripcion.trim() ? 1 : 0)
    + (form.tags.length ? 1 : 0)
    + (form.depende_de_ids.length ? 1 : 0)
    + (form.monto_asignado.trim() || form.monto_ejecutado.trim() ? 1 : 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar tarea' : 'Nueva tarea'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid gap-1.5">
            <Label htmlFor="t-nom">Tarea</Label>
            <Input
              id="t-nom"
              required
              autoFocus
              value={form.nombre}
              onChange={(e) => setForm((s) => ({ ...s, nombre: e.target.value }))}
              placeholder="¿Qué hay que hacer?"
            />
          </div>
          {fasesProyecto.length > 0 && (
            <div className="grid gap-1.5">
              <Label htmlFor="t-fase">Fase</Label>
              <select
                id="t-fase"
                className={selectClass}
                required
                value={form.fase}
                onChange={(e) => setForm((s) => ({ ...s, fase: e.target.value }))}
              >
                <option value="">Elegir fase</option>
                {fasesProyecto.map((f) => (
                  <option key={f} value={f}>Fase {f}</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="t-resp">Responsable</Label>
            <EmpleadoSearchSelect
              id="t-resp"
              soloCatalogo
              empleados={empleadosConLegacy.filter((e) => !String(e._id).startsWith('__legacy__:'))}
              value={{ responsable: form.responsable, responsable_id: form.responsable_id }}
              onChange={handleResponsableChange}
              placeholder="Buscar en el equipo…"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="t-ff">Fecha fin</Label>
              <Input
                id="t-ff"
                type="date"
                value={form.fecha_fin}
                onChange={(e) => {
                  const fecha_fin = e.target.value
                  setForm((s) => {
                    if (s.fecha_inicio && fecha_fin) {
                      const dias = diasEntre(s.fecha_inicio, fecha_fin)
                      if (dias >= 1) return { ...s, fecha_fin, duracion_dias: String(dias) }
                    }
                    return { ...s, fecha_fin }
                  })
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="t-est">Estado</Label>
              <select
                id="t-est"
                className={selectClass}
                value={form.estado}
                onChange={(e) => setForm((s) => ({ ...s, estado: e.target.value }))}
              >
                {!estados.some((x) => x.clave === form.estado) && (
                  <option value={form.estado}>{form.estado}</option>
                )}
                {estados.map((e) => (
                  <option key={e.clave} value={e.clave}>{e.etiqueta}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="t-pri">Prioridad</Label>
              <select
                id="t-pri"
                className={selectClass}
                value={form.prioridad}
                onChange={(e) =>
                  setForm((s) => ({ ...s, prioridad: e.target.value as TareaPrioridad | '' }))
                }
              >
                <option value="">— Sin prioridad —</option>
                <option value="Alta">Alta</option>
                <option value="Media">Media</option>
                <option value="Baja">Baja</option>
              </select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {isEdit
              ? 'Cambia lo esencial y guarda.'
              : 'La fecha fin viene del proyecto; ajústala si esta tarea termina antes.'}
          </p>

          <div className="overflow-hidden rounded-lg border border-border">
            <button
              type="button"
              onClick={() => setMasOpciones((v) => !v)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-[var(--navy)] hover:bg-muted/40"
            >
              <span className="flex-1">
                Más opciones
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  Descripción, etiquetas, fechas, avance, presupuesto, dependencias
                  {opcionesActivas > 0 ? ` · ${opcionesActivas} en uso` : ''}
                </span>
              </span>
              <ChevronDown
                className={cn('size-4 shrink-0 text-muted-foreground transition-transform', masOpciones && 'rotate-180')}
              />
            </button>
            {masOpciones && (
              <div className="space-y-3 border-t border-border p-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="t-desc">Descripción</Label>
                  <Textarea
                    id="t-desc"
                    rows={2}
                    value={form.descripcion}
                    onChange={(e) => setForm((s) => ({ ...s, descripcion: e.target.value }))}
                  />
                </div>
                <TareaTagsInput
                  id="t-tags"
                  value={form.tags}
                  onChange={(tags) => setForm((s) => ({ ...s, tags }))}
                  suggestions={tagSugerencias}
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="t-fi">Inicio</Label>
                    <Input
                      id="t-fi"
                      type="date"
                      value={form.fecha_inicio}
                      onChange={(e) => {
                        const fecha_inicio = e.target.value
                        setForm((s) => {
                          // El fin se conserva; solo se corrige si quedaría antes del inicio.
                          const fecha_fin = fecha_inicio && s.fecha_fin && s.fecha_fin < fecha_inicio
                            ? fecha_inicio
                            : s.fecha_fin
                          const dias = fecha_inicio && fecha_fin ? diasEntre(fecha_inicio, fecha_fin) : 0
                          return {
                            ...s,
                            fecha_inicio,
                            fecha_fin,
                            duracion_dias: dias >= 1 ? String(dias) : s.duracion_dias,
                          }
                        })
                      }}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="t-dur">Duración (días)</Label>
                    <Input
                      id="t-dur"
                      type="number"
                      min={1}
                      step={1}
                      value={form.duracion_dias}
                      onChange={(e) => {
                        const duracion_dias = e.target.value
                        setForm((s) => {
                          const n = Math.floor(Number(duracion_dias))
                          if (s.fecha_inicio && Number.isFinite(n) && n >= 1) {
                            return { ...s, duracion_dias, fecha_fin: finDesdeDuracion(s.fecha_inicio, n) }
                          }
                          return { ...s, duracion_dias }
                        })
                      }}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="t-pct">% avance</Label>
                    <Input
                      id="t-pct"
                      type="number"
                      min={0}
                      max={100}
                      value={form.porcentaje}
                      onChange={(e) => setForm((s) => ({ ...s, porcentaje: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="grid gap-3 rounded-md border border-[var(--navy)]/15 bg-[var(--blue-lt)]/20 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--navy)]">
                    Presupuesto de la tarea
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="t-monto-asig">Monto asignado</Label>
                      <Input
                        id="t-monto-asig"
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="0.00"
                        value={form.monto_asignado}
                        onChange={(e) => setForm((s) => ({ ...s, monto_asignado: e.target.value }))}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="t-monto-ejec">Monto ejecutado (opcional)</Label>
                      <Input
                        id="t-monto-ejec"
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="Auto por % avance"
                        value={form.monto_ejecutado}
                        onChange={(e) => setForm((s) => ({ ...s, monto_ejecutado: e.target.value }))}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Si no indicas ejecutado, se estima: asignado × % avance. Los montos se suman al presupuesto del proyecto.
                  </p>
                </div>
                {candidatasDependencia.length > 0 && (
                  <div className="grid gap-1.5">
                    <Label>Depende de (predecesoras)</Label>
                    <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-md border border-border bg-muted/20 p-2">
                      {candidatasDependencia.map((t) => (
                        <label
                          key={t._id}
                          className="flex cursor-pointer items-start gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted/40"
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 size-3.5 accent-[var(--navy)]"
                            checked={form.depende_de_ids.includes(t._id)}
                            onChange={() => toggleDependencia(t._id)}
                          />
                          <span className="min-w-0 flex-1 leading-snug">
                            {t.nombre}
                            <span className="ml-1 text-xs text-muted-foreground">({t.estado})</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  Los adjuntos se agregan desde el detalle de la tarea, después de guardar.
                </p>
              </div>
            )}
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-[var(--lime)] text-[var(--navy)] hover:bg-[var(--lime)]/90"
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
