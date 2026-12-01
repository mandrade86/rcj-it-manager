import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Pencil, Plus, RefreshCw, Smartphone, Trash2, Upload } from 'lucide-react'

import { EmpleadoSearchSelect } from '@/components/empleados/EmpleadoSearchSelect'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { fetchEmpleados } from '@/lib/api/empleados'
import { formatDateDMY } from '@/lib/format'
import {
  deleteLinea, fetchLineas, fetchLineasResumen, importarLineas, recuzarLineas, saveLinea,
} from '@/lib/api/lineasMoviles'
import { useAuthStore } from '@/store/authStore'
import type { EmpleadoDoc } from '@/types/empleado'
import {
  lineaEmpleado,
  type LineaGrupo,
  type LineaMovil,
  type LineasResumen,
  type RecomendacionCodigo,
  type SituacionLinea,
} from '@/types/lineaMovil'

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none'

const SIT_LABEL: Record<SituacionLinea, string> = {
  vigente: 'Vigente',
  por_vencer: 'Por vencer',
  vencida: 'Vencida',
  sin_fecha: 'Sin fecha',
}

function isoInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

type Form = {
  numero: string
  modelo_terminal: string
  estado_contrato: string
  fecha_activacion: string
  fecha_renovacion: string
  fecha_vencimiento: string
  nombre_plan: string
  nombre_cliente: string
  empleado_id: string
  empleado_nombre: string
  notas: string
  observacion: string
}

function emptyForm(): Form {
  return {
    numero: '', modelo_terminal: '', estado_contrato: 'ACTIVO',
    fecha_activacion: '', fecha_renovacion: '', fecha_vencimiento: '',
    nombre_plan: '', nombre_cliente: '', empleado_id: '', empleado_nombre: '', notas: '', observacion: '',
  }
}

function fromLinea(l: LineaMovil): Form {
  const emp = lineaEmpleado(l)
  return {
    numero: l.numero,
    modelo_terminal: l.modelo_terminal ?? '',
    estado_contrato: l.estado_contrato ?? '',
    fecha_activacion: isoInput(l.fecha_activacion),
    fecha_renovacion: isoInput(l.fecha_renovacion),
    fecha_vencimiento: isoInput(l.fecha_vencimiento),
    nombre_plan: l.nombre_plan ?? '',
    nombre_cliente: l.nombre_cliente ?? '',
    empleado_id: emp?._id ?? '',
    empleado_nombre: emp?.nombre ?? '',
    notas: l.notas ?? '',
    observacion: l.observacion ?? '',
  }
}

export function LineasMovilesPage() {
  const puedeEditar = useAuthStore((s) => s.hasPermiso('lineas:editar') || s.hasPermiso('*'))
  const fileRef = useRef<HTMLInputElement>(null)
  const [resumen, setResumen] = useState<LineasResumen | null>(null)
  const [lineas, setLineas] = useState<LineaMovil[]>([])
  const [empleados, setEmpleados] = useState<EmpleadoDoc[]>([])
  const [q, setQ] = useState('')
  const [asignacion, setAsignacion] = useState('')
  const [vencimiento, setVencimiento] = useState('')
  const [plan, setPlan] = useState('')
  const [recomendacion, setRecomendacion] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [pendiente, setPendiente] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [r, list] = await Promise.all([
        fetchLineasResumen(),
        fetchLineas({ q, asignacion, vencimiento, plan, recomendacion }),
      ])
      setResumen(r)
      setLineas(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las líneas')
    } finally {
      setLoading(false)
    }
  }, [q, asignacion, vencimiento, plan, recomendacion])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    if (!pendiente) return
    const l = lineas.find((x) => x._id === pendiente)
    if (!l) return
    setEditId(l._id)
    setForm(fromLinea(l))
    setPendiente(null)
  }, [lineas, pendiente])

  useEffect(() => {
    void fetchEmpleados({ todos: true }).then(setEmpleados).catch(() => setEmpleados([]))
  }, [])

  const planes = useMemo(
    () => [...new Set(lineas.map((l) => l.nombre_plan).filter(Boolean))].sort(),
    [lineas],
  )

  async function onImport(file: File) {
    setAviso(null)
    setError(null)
    try {
      const r = await importarLineas(file)
      setAviso(
        `Leídas ${r.leidas}: ${r.creadas} nuevas, ${r.actualizadas} actualizadas, ${r.cruzadas} cruzadas con un empleado, ${r.sin_empleado} sin coincidencia.`,
      )
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo importar')
    }
  }

  async function onRecruzar() {
    setError(null)
    try {
      const r = await recuzarLineas()
      setAviso(`Cruce listo: ${r.asignadas} asignadas al maestro, ${r.liberadas} quedaron sin empleado. Las asignaciones manuales no se tocaron.`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cruzar')
    }
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    try {
      await saveLinea(editId, {
        numero: form.numero,
        modelo_terminal: form.modelo_terminal,
        estado_contrato: form.estado_contrato,
        fecha_activacion: form.fecha_activacion || null,
        fecha_renovacion: form.fecha_renovacion || null,
        fecha_vencimiento: form.fecha_vencimiento || null,
        nombre_plan: form.nombre_plan,
        nombre_cliente: form.nombre_cliente,
        empleado_id: form.empleado_id || null,
        notas: form.notas,
        observacion: form.observacion,
      })
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(l: LineaMovil) {
    if (!window.confirm(`¿Quitar la línea ${l.numero_formato ?? l.numero} del inventario?`)) return
    try {
      await deleteLinea(l._id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--navy)]">Líneas móviles</h1>
          <p className="text-sm text-muted-foreground">
            Inventario del operador cruzado con el teléfono del maestro de empleados.
          </p>
        </div>
        {puedeEditar && (
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void onImport(f)
                e.target.value = ''
              }}
            />
            <Button type="button" variant="outline" className="gap-1.5" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Importar Excel
            </Button>
            <Button type="button" variant="outline" className="gap-1.5" onClick={() => void onRecruzar()}>
              <RefreshCw className="size-4" /> Cruzar con empleados
            </Button>
            <Button
              type="button"
              className="gap-1.5 bg-[var(--lime)] text-[var(--navy)] hover:bg-[var(--lime)]/90"
              onClick={() => { setEditId(null); setForm(emptyForm()) }}
            >
              <Plus className="size-4" /> Nueva línea
            </Button>
          </div>
        )}
      </div>

      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {aviso && <p className="rounded-md bg-[var(--lime-lt)] px-3 py-2 text-sm text-[var(--navy)]">{aviso}</p>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<Smartphone className="size-4" />} label="Líneas en inventario" value={resumen?.total ?? 0} hint={`${resumen?.contrato_activo ?? 0} con contrato activo`} />
        <Kpi label="Asignadas a un activo" value={resumen?.asignadas ?? 0} hint={`${resumen?.sin_asignar ?? 0} sin empleado`} />
        <Kpi label="Vencidas" value={resumen?.vencidas ?? 0} tone="danger" hint={`${resumen?.por_vencer ?? 0} vencen en 90 días`} />
        <Kpi label="En empleado inactivo" value={resumen?.asignadas_inactivo ?? 0} tone="warn" hint="Líneas a recuperar" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-[var(--navy)]">Líneas por plan</CardTitle></CardHeader>
          <CardContent className="h-64">
            {(resumen?.por_plan.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">Importa el Excel del operador para ver el inventario.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resumen?.por_plan ?? []} layout="vertical" margin={{ left: 16, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="plan" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Líneas" fill="#002060" radius={4} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-[var(--navy)]">Vencimientos por mes</CardTitle></CardHeader>
          <CardContent className="h-64">
            {(resumen?.vencen_por_mes.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">No hay vencimientos futuros.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resumen?.vencen_por_mes ?? []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Líneas" fill="#70AD47" radius={4} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {(resumen?.decisiones.length ?? 0) > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-[var(--navy)]">
              <AlertTriangle className="size-4 text-amber-600" /> Para decidir
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {resumen?.decisiones.map((d) => (
              <button
                key={d.tipo}
                type="button"
                className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-left hover:bg-muted/50"
                onClick={() => {
                  if (d.tipo === 'vencida') setVencimiento('vencida')
                  else if (d.tipo === 'por_vencer') setVencimiento('por_vencer')
                  else if (d.tipo === 'sin_asignar') setAsignacion('sin_asignar')
                  else if (d.tipo === 'inactivo') setAsignacion('inactivo')
                }}
              >
                <p className="text-sm font-medium text-[var(--navy)]">{d.cantidad} · {d.titulo}</p>
                <p className="text-xs text-muted-foreground">{d.detalle}</p>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      <AnalisisLineas
        resumen={resumen}
        puedeEditar={puedeEditar}
        onVer={(codigo) => {
          setRecomendacion(codigo)
          setAsignacion(codigo === 'cancelar' || codigo === 'revisar' ? 'sin_asignar' : '')
          setVencimiento('')
        }}
        onEditar={(id, numero) => {
          const l = lineas.find((x) => x._id === id)
          if (l) {
            setEditId(l._id)
            setForm(fromLinea(l))
            return
          }
          setAsignacion('')
          setVencimiento('')
          setPlan('')
          setRecomendacion('')
          setQ(numero)
          setPendiente(id)
        }}
      />

      {(resumen?.maestro_sin_linea.length ?? 0) > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-[var(--navy)]">
              Teléfonos del maestro que no están en el reporte ({resumen?.maestro_sin_linea.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-40 overflow-auto text-sm">
            {resumen?.maestro_sin_linea.map((e) => (
              <p key={e._id} className="border-b border-border/60 py-1">
                <span className="font-medium">{e.nombre}</span>
                <span className="text-muted-foreground"> · {e.telefono} · {e.departamento || 'Sin departamento'}</span>
              </p>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Buscar número, plan o empleado" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={selectClass + ' max-w-[180px]'} value={asignacion} onChange={(e) => setAsignacion(e.target.value)}>
          <option value="">Asignación</option>
          <option value="asignada">Asignada (activo)</option>
          <option value="sin_asignar">Sin asignar</option>
          <option value="inactivo">Empleado inactivo</option>
        </select>
        <select className={selectClass + ' max-w-[160px]'} value={vencimiento} onChange={(e) => setVencimiento(e.target.value)}>
          <option value="">Vencimiento</option>
          <option value="vencida">Vencida</option>
          <option value="por_vencer">Por vencer (90 días)</option>
          <option value="vigente">Vigente</option>
        </select>
        <select className={selectClass + ' max-w-[200px]'} value={recomendacion} onChange={(e) => setRecomendacion(e.target.value)}>
          <option value="">Recomendación</option>
          <option value="cancelar">Cancelar</option>
          <option value="no_cancelar">No cancelar</option>
          <option value="reasignar">Reasignar</option>
          <option value="revisar">Revisar</option>
        </select>
        <select className={selectClass + ' max-w-[180px]'} value={plan} onChange={(e) => setPlan(e.target.value)}>
          <option value="">Plan</option>
          {(resumen?.por_plan ?? []).map((p) => (
            <option key={p.plan} value={p.plan}>{p.plan}</option>
          ))}
          {planes.filter((p) => !(resumen?.por_plan ?? []).some((x) => x.plan === p)).map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      <div className="overflow-auto rounded-lg border border-border bg-white">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="bg-[var(--navy)] text-xs text-white">
            <tr>
              <th className="px-3 py-2 font-medium">Número</th>
              <th className="px-3 py-2 font-medium">Empleado</th>
              <th className="px-3 py-2 font-medium">Plan</th>
              <th className="px-3 py-2 font-medium">Equipo</th>
              <th className="px-3 py-2 font-medium">Vence</th>
              <th className="px-3 py-2 font-medium">Situación</th>
              <th className="px-3 py-2 font-medium">Recomendación</th>
              <th className="px-3 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={8} className="px-3 py-6 text-muted-foreground">Cargando…</td></tr>
            )}
            {!loading && lineas.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-muted-foreground">No hay líneas con ese filtro. Importa el Excel «Reporte Líneas».</td></tr>
            )}
            {lineas.map((l) => {
              const emp = lineaEmpleado(l)
              return (
                <tr key={l._id} className="border-t border-border">
                  <td className="px-3 py-2 font-medium">{l.numero_formato ?? l.numero}</td>
                  <td className="px-3 py-2">
                    {emp ? (
                      <span>
                        {emp.nombre}
                        <span className="block text-xs text-muted-foreground">
                          {l.departamento || emp.departamento || emp.puesto || ''}
                          {l.unidad_negocio && l.unidad_negocio !== 'Sin unidad de negocio' ? ` · ${l.unidad_negocio}` : ''}
                          {emp.activo === false ? ' · inactivo' : ''}
                          {l.origen_asignacion === 'manual' ? ' · manual' : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Sin asignar</span>
                    )}
                  </td>
                  <td className="px-3 py-2">{l.nombre_plan || '—'}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{l.modelo_terminal || '—'}</td>
                  <td className="px-3 py-2">{formatDateDMY(l.fecha_vencimiento)}</td>
                  <td className="px-3 py-2">
                    <span className={
                      l.situacion === 'vencida' ? 'text-red-700'
                        : l.situacion === 'por_vencer' ? 'text-amber-700'
                          : 'text-emerald-800'
                    }>
                      {SIT_LABEL[l.situacion ?? 'sin_fecha']}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {l.recomendacion ? (
                      <span title={l.recomendacion.motivo} className={tonoRecomendacion(l.recomendacion.codigo)}>
                        {l.recomendacion.titulo}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {puedeEditar && (
                      <span className="inline-flex gap-1">
                        <button type="button" className="rounded p-1 hover:bg-muted" title="Editar" onClick={() => { setEditId(l._id); setForm(fromLinea(l)) }}>
                          <Pencil className="size-3.5" />
                        </button>
                        <button type="button" className="rounded p-1 hover:bg-red-50 hover:text-red-700" title="Eliminar" onClick={() => void onDelete(l)}>
                          <Trash2 className="size-3.5" />
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={Boolean(form)} onOpenChange={(o) => { if (!o) setForm(null) }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editId ? 'Editar línea' : 'Nueva línea'}</DialogTitle>
          </DialogHeader>
          {form && (
            <form onSubmit={(e) => void onSave(e)} className="space-y-3">
              <div className="grid gap-1.5">
                <Label>Número</Label>
                <Input required value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} />
              </div>
              <div className="grid gap-1.5">
                <Label>Empleado</Label>
                <EmpleadoSearchSelect
                  empleados={empleados}
                  soloCatalogo
                  value={{ responsable: form.empleado_nombre, responsable_id: form.empleado_id }}
                  onChange={(v) => setForm({ ...form, empleado_id: v.responsable_id, empleado_nombre: v.responsable })}
                  placeholder="Buscar en el maestro…"
                />
                <p className="text-xs text-muted-foreground">
                  Si lo eliges aquí, la asignación queda manual y el cruce automático no la pisa.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label>Plan</Label>
                  <Input value={form.nombre_plan} onChange={(e) => setForm({ ...form, nombre_plan: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Estado del contrato</Label>
                  <Input value={form.estado_contrato} onChange={(e) => setForm({ ...form, estado_contrato: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Equipo</Label>
                <Input value={form.modelo_terminal} onChange={(e) => setForm({ ...form, modelo_terminal: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label>Activación</Label>
                  <Input type="date" value={form.fecha_activacion} onChange={(e) => setForm({ ...form, fecha_activacion: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Renovación</Label>
                  <Input type="date" value={form.fecha_renovacion} onChange={(e) => setForm({ ...form, fecha_renovacion: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Vencimiento</Label>
                  <Input type="date" value={form.fecha_vencimiento} onChange={(e) => setForm({ ...form, fecha_vencimiento: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Observación</Label>
                <textarea
                  className="min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none"
                  placeholder="Por qué se queda, se reasigna o se cancela"
                  value={form.observacion}
                  onChange={(e) => setForm({ ...form, observacion: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Notas</Label>
                <Input value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
                <Button type="submit" disabled={saving} className="bg-[var(--lime)] text-[var(--navy)] hover:bg-[var(--lime)]/90">
                  {saving ? 'Guardando…' : 'Guardar'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

const TONO: Record<RecomendacionCodigo, string> = {
  cancelar: 'font-medium text-red-700',
  no_cancelar: 'font-medium text-emerald-800',
  reasignar: 'font-medium text-amber-700',
  revisar: 'text-muted-foreground',
}

function tonoRecomendacion(codigo: RecomendacionCodigo): string {
  return TONO[codigo]
}

function AnalisisLineas({
  resumen, puedeEditar, onVer, onEditar,
}: {
  resumen: LineasResumen | null
  puedeEditar: boolean
  onVer: (codigo: RecomendacionCodigo) => void
  onEditar: (id: string, numero: string) => void
}) {
  const rec = resumen?.recomendacion
  const sin = resumen?.sin_asignar_detalle ?? []
  if (!resumen) return null
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <button type="button" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-left" onClick={() => onVer('cancelar')}>
          <p className="text-2xl font-semibold text-red-700">{rec?.cancelar ?? 0}</p>
          <p className="text-xs text-red-800">Se pueden cancelar</p>
        </button>
        <button type="button" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-left" onClick={() => onVer('no_cancelar')}>
          <p className="text-2xl font-semibold text-emerald-800">{rec?.no_cancelar ?? 0}</p>
          <p className="text-xs text-emerald-900">No cancelar</p>
        </button>
        <button type="button" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left" onClick={() => onVer('reasignar')}>
          <p className="text-2xl font-semibold text-amber-800">{rec?.reasignar ?? 0}</p>
          <p className="text-xs text-amber-900">Reasignar (empleado inactivo)</p>
        </button>
        <button type="button" className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-left" onClick={() => onVer('revisar')}>
          <p className="text-2xl font-semibold text-[var(--navy)]">{rec?.revisar ?? 0}</p>
          <p className="text-xs text-muted-foreground">Revisar con el operador</p>
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        Cancelar: nadie activo la usa y ya venció, vence en 90 días o el contrato no está activo.
        No cancelar: la usa un colaborador activo, o sigue vigente y conviene reasignarla.
        Departamento y unidad de negocio salen del empleado del EHR.
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        <GrupoTabla titulo="Por departamento (EHR)" filas={resumen.por_departamento ?? []} />
        <GrupoTabla titulo="Por unidad de negocio (EHR)" filas={resumen.por_unidad_negocio ?? []} />
      </div>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-[var(--navy)]">Líneas sin asignar ({sin.length})</CardTitle>
        </CardHeader>
        <CardContent className="max-h-80 overflow-auto p-0">
          {sin.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">Todas las líneas tienen un empleado.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[var(--navy)] text-xs text-white">
                <tr>
                  <th className="px-3 py-2 font-medium">Número</th>
                  <th className="px-3 py-2 font-medium">Plan</th>
                  <th className="px-3 py-2 font-medium">Vence</th>
                  <th className="px-3 py-2 font-medium">Qué hacer</th>
                  <th className="px-3 py-2 font-medium">Observación</th>
                  {puedeEditar && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody>
                {sin.map((l) => (
                  <tr key={l._id} className="border-t border-border">
                    <td className="px-3 py-2 font-medium">{l.numero}</td>
                    <td className="px-3 py-2">{l.plan || '—'}</td>
                    <td className="px-3 py-2">{formatDateDMY(l.vencimiento)}</td>
                    <td className="px-3 py-2">
                      <span className={tonoRecomendacion(l.recomendacion.codigo)}>{l.recomendacion.titulo}</span>
                      <span className="block text-xs text-muted-foreground">{l.recomendacion.motivo}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">{l.observacion || '—'}</td>
                    {puedeEditar && (
                      <td className="px-3 py-2 text-right">
                        <button type="button" className="text-xs text-[var(--navy)] underline" onClick={() => onEditar(l._id, l.numero)}>
                          Observación
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function GrupoTabla({ titulo, filas }: { titulo: string; filas: LineaGrupo[] }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm text-[var(--navy)]">{titulo}</CardTitle></CardHeader>
      <CardContent className="max-h-64 overflow-auto p-0">
        {filas.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted-foreground">Sin datos.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-1 font-medium">Nombre</th>
                <th className="px-3 py-1 font-medium">Total</th>
                <th className="px-3 py-1 font-medium">Sin asignar</th>
                <th className="px-3 py-1 font-medium">Cancelar</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((g) => (
                <tr key={g.nombre} className="border-t border-border">
                  <td className="px-3 py-1.5">{g.nombre}</td>
                  <td className="px-3 py-1.5">{g.total}</td>
                  <td className="px-3 py-1.5">{g.sin_asignar}</td>
                  <td className="px-3 py-1.5 text-red-700">{g.cancelar}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  )
}

function Kpi({
  label, value, hint, tone, icon,
}: {
  label: string
  value: number
  hint?: string
  tone?: 'danger' | 'warn'
  icon?: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">{icon}{label}</p>
        <p className={
          'mt-1 text-2xl font-semibold ' + (
            tone === 'danger' && value > 0 ? 'text-red-700'
              : tone === 'warn' && value > 0 ? 'text-amber-700'
                : 'text-[var(--navy)]'
          )
        }>{value}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  )
}
