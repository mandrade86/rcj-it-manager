import { useCallback, useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Loader2, Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  deleteContratoGasto,
  fetchBiCeco,
  saveContratoGasto,
  type BiCecoPayload,
  type ContratoGastoIt,
} from '@/lib/api/costosIt'
import { formatDateDMY, formatMoney } from '@/lib/format'
import { useAuthStore } from '@/store/authStore'

const selectClass =
  'flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none'

const ACCION: Record<string, string> = {
  subir: 'Subir',
  bajar: 'Bajar',
  mantener: 'Mantener',
  revisar: 'Revisar',
}

type FormContrato = {
  proveedor: string
  ceco: string
  objeto: string
  monto_anual: string
  moneda: 'USD' | 'HNL'
  fecha_inicio: string
  fecha_fin: string
  estado: ContratoGastoIt['estado']
  notas: string
  origen: 'manual' | 'sap'
}

function vacio(): FormContrato {
  return {
    proveedor: '', ceco: '', objeto: '', monto_anual: '', moneda: 'USD',
    fecha_inicio: '', fecha_fin: '', estado: 'Vigente', notas: '', origen: 'manual',
  }
}

function iso(v?: string | null): string {
  if (!v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

export function GastosBiCecoPage() {
  const puedeEditar = useAuthStore((s) => s.hasPermiso('it:gastos:config') || s.hasPermiso('*'))
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [empresa, setEmpresa] = useState('')
  const [data, setData] = useState<BiCecoPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<FormContrato | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchBiCeco({
        anio_actual: anio,
        anio_anterior: anio - 1,
        empresa: empresa || undefined,
      }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer SAP')
    } finally {
      setLoading(false)
    }
  }, [anio, empresa])

  useEffect(() => { void load() }, [load])

  async function onSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    try {
      await saveContratoGasto(editId, {
        proveedor: form.proveedor,
        ceco: form.ceco,
        objeto: form.objeto,
        monto_anual: Number(form.monto_anual) || 0,
        moneda: form.moneda,
        fecha_inicio: form.fecha_inicio || null,
        fecha_fin: form.fecha_fin || null,
        estado: form.estado,
        notas: form.notas,
        origen: form.origen,
      })
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el contrato')
    } finally {
      setSaving(false)
    }
  }

  const chartCeco = (data?.por_ceco ?? []).slice(0, 8).map((c) => ({
    ceco: c.ceco.length > 18 ? `${c.ceco.slice(0, 16)}…` : c.ceco,
    [String(data?.anio_anterior)]: c.monto_anterior,
    [String(data?.anio_actual)]: c.anualizado_actual,
    [`Presup. ${data?.anio_presupuesto}`]: c.recomendado,
  }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--navy)]">BI de gastos IT</h1>
          <p className="text-sm text-muted-foreground">
            {data ? `${data.anio_anterior} contra ${data.anio_actual}, presupuesto ${data.anio_presupuesto} por CECO de SAP.` : 'Comparativo y presupuesto por centro de costo.'}
            {data?.vista ? ` Vista ${data.vista}.` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <select className={selectClass} value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
            {[anio - 1, anio, anio + 1, 2025, 2026, 2027].filter((y, i, arr) => arr.indexOf(y) === i).sort().map((y) => (
              <option key={y} value={y}>{y} vs {y - 1}</option>
            ))}
          </select>
          <select className={selectClass} value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="">Todas las empresas</option>
            {(data?.empresas ?? []).map((emp) => <option key={emp} value={emp}>{emp}</option>)}
          </select>
        </div>
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Leyendo SAP…</p>}

      <div className="grid gap-3 sm:grid-cols-4">
        <Kpi titulo={`Gasto ${data?.anio_anterior ?? ''}`} valor={formatMoney(data?.total_anterior)} />
        <Kpi titulo={`Gasto ${data?.anio_actual ?? ''} (${data?.meses_actual ?? 0} meses)`} valor={formatMoney(data?.total_actual)} />
        <Kpi titulo={`Corrida ${data?.anio_actual ?? ''}`} valor={formatMoney(data?.total_anualizado)} sub={`${(data?.variacion_pct ?? 0).toFixed(1)}% vs año anterior`} />
        <Kpi titulo={`Presupuesto ${data?.anio_presupuesto ?? ''}`} valor={formatMoney(data?.total_recomendado)} sub="Suma de la recomendación por CECO" />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-[var(--navy)]">Gasto mensual</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.por_mes ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatMoney(Number(v))} />
                <Legend />
                <Line dataKey="anterior" name={String(data?.anio_anterior ?? '')} stroke="#1F4E79" strokeWidth={2} dot={false} />
                <Line dataKey="actual" name={String(data?.anio_actual ?? '')} stroke="#70AD47" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-[var(--navy)]">Top CECO: año cerrado, corrida y presupuesto</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartCeco}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="ceco" tick={{ fontSize: 10 }} interval={0} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatMoney(Number(v))} />
                <Legend />
                <Bar dataKey={String(data?.anio_anterior ?? 'anterior')} fill="#1F4E79" />
                <Bar dataKey={String(data?.anio_actual ?? 'actual')} fill="#70AD47" />
                <Bar dataKey={`Presup. ${data?.anio_presupuesto ?? ''}`} fill="#002060" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-[var(--navy)]">Recomendación {data?.anio_presupuesto} por CECO</CardTitle>
        </CardHeader>
        <CardContent className="overflow-auto p-0">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-[var(--navy)] text-xs text-white">
              <tr>
                <th className="px-3 py-2 font-medium">CECO</th>
                <th className="px-3 py-2 font-medium text-right">{data?.anio_anterior}</th>
                <th className="px-3 py-2 font-medium text-right">{data?.anio_actual}</th>
                <th className="px-3 py-2 font-medium text-right">Corrida</th>
                <th className="px-3 py-2 font-medium text-right">Presupuesto</th>
                <th className="px-3 py-2 font-medium">Acción</th>
                <th className="px-3 py-2 font-medium">Por qué</th>
              </tr>
            </thead>
            <tbody>
              {(data?.por_ceco ?? []).map((c) => (
                <tr key={c.ceco} className="border-t border-border">
                  <td className="px-3 py-2 font-medium">{c.ceco}</td>
                  <td className="px-3 py-2 text-right">{formatMoney(c.monto_anterior)}</td>
                  <td className="px-3 py-2 text-right">{formatMoney(c.monto_actual)}</td>
                  <td className="px-3 py-2 text-right">{formatMoney(c.anualizado_actual)}</td>
                  <td className="px-3 py-2 text-right font-medium">{formatMoney(c.recomendado)}</td>
                  <td className="px-3 py-2">{ACCION[c.accion]}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{c.motivo}</td>
                </tr>
              ))}
              {!loading && (data?.por_ceco.length ?? 0) === 0 && (
                <tr><td colSpan={7} className="px-3 py-6 text-muted-foreground">SAP no devolvió gasto para esos años. Revisa la vista de costos IT.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm text-[var(--navy)]">Contratos registrados ({data?.contratos.length ?? 0})</CardTitle>
            {puedeEditar && (
              <Button size="sm" className="bg-[var(--lime)] text-[var(--navy)]" onClick={() => { setEditId(null); setForm(vacio()) }}>
                <Plus className="size-3.5" /> Nuevo
              </Button>
            )}
          </CardHeader>
          <CardContent className="max-h-80 space-y-2 overflow-auto text-sm">
            {(data?.contratos ?? []).length === 0 && <p className="text-muted-foreground">Todavía no hay contratos cargados.</p>}
            {(data?.contratos ?? []).map((c) => (
              <div key={c._id} className="flex items-start justify-between gap-2 border-b border-border/70 py-2">
                <div>
                  <p className="font-medium">{c.proveedor}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.ceco || 'Sin CECO'} · {c.estado} · {formatMoney(c.monto_anual, c.moneda)} / año
                    {c.fecha_fin ? ` · vence ${formatDateDMY(c.fecha_fin)}` : ''}
                  </p>
                  {c.objeto && <p className="text-xs">{c.objeto}</p>}
                </div>
                {puedeEditar && (
                  <span className="flex gap-1">
                    <button type="button" className="text-xs underline" onClick={() => {
                      setEditId(c._id)
                      setForm({
                        proveedor: c.proveedor, ceco: c.ceco, objeto: c.objeto,
                        monto_anual: String(c.monto_anual), moneda: c.moneda,
                        fecha_inicio: iso(c.fecha_inicio), fecha_fin: iso(c.fecha_fin),
                        estado: c.estado, notas: c.notas, origen: c.origen,
                      })
                    }}>Editar</button>
                    <button type="button" className="text-red-700" title="Quitar" onClick={() => {
                      if (window.confirm(`¿Quitar el contrato de ${c.proveedor}?`)) {
                        void deleteContratoGasto(c._id).then(load)
                      }
                    }}><Trash2 className="size-3.5" /></button>
                  </span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-[var(--navy)]">Contratos que se ven en SAP</CardTitle>
          </CardHeader>
          <CardContent className="max-h-80 space-y-2 overflow-auto text-sm">
            <p className="text-xs text-muted-foreground">
              Proveedor que se repite al menos 6 meses, o en los dos años, sobre el mismo CECO. Sirve para no dejar un contrato solo en el Excel.
            </p>
            {(data?.contratos_detectados ?? []).map((d) => (
              <div key={`${d.proveedor}|${d.ceco}`} className="flex items-start justify-between gap-2 border-b border-border/70 py-2">
                <div>
                  <p className="font-medium">{d.proveedor}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.ceco} · {d.meses} meses · anual {formatMoney(d.monto_anual)}
                    {d.registrado ? ' · ya registrado' : ''}
                  </p>
                </div>
                {puedeEditar && !d.registrado && (
                  <button type="button" className="text-xs text-[var(--navy)] underline" onClick={() => {
                    setEditId(null)
                    setForm({
                      ...vacio(),
                      proveedor: d.proveedor,
                      ceco: d.ceco === 'Sin CECO' ? '' : d.ceco,
                      monto_anual: String(d.monto_anual),
                      origen: 'sap',
                      objeto: 'Detectado en el gasto SAP',
                    })
                  }}>Registrar</button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Dialog open={Boolean(form)} onOpenChange={(o) => { if (!o) setForm(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{editId ? 'Editar contrato' : 'Nuevo contrato'}</DialogTitle></DialogHeader>
          {form && (
            <form className="space-y-3" onSubmit={(e) => void onSave(e)}>
              <div className="grid gap-1.5">
                <Label>Proveedor</Label>
                <Input required value={form.proveedor} onChange={(e) => setForm({ ...form, proveedor: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label>CECO</Label>
                  <Input value={form.ceco} onChange={(e) => setForm({ ...form, ceco: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Monto anual</Label>
                  <Input type="number" step="0.01" value={form.monto_anual} onChange={(e) => setForm({ ...form, monto_anual: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Qué cubre</Label>
                <Input value={form.objeto} onChange={(e) => setForm({ ...form, objeto: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label>Inicio</Label>
                  <Input type="date" value={form.fecha_inicio} onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Vence</Label>
                  <Input type="date" value={form.fecha_fin} onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Estado</Label>
                  <select className={selectClass} value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value as FormContrato['estado'] })}>
                    <option>Vigente</option>
                    <option>Por vencer</option>
                    <option>Vencido</option>
                    <option>En negociación</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Notas</Label>
                <Input value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
                <Button type="submit" disabled={saving} className="bg-[var(--lime)] text-[var(--navy)]">{saving ? 'Guardando…' : 'Guardar'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Kpi({ titulo, valor, sub }: { titulo: string; valor: string; sub?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-[var(--text-muted)]">{titulo}</CardTitle></CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold">{valor}</p>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  )
}
