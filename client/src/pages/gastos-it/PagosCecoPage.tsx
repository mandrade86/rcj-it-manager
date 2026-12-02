import { useCallback, useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  deletePagoCeco,
  fetchPagosCeco,
  savePagoCeco,
  type PagoCeco,
  type PresentacionCeco,
} from '@/lib/api/costosIt'
import { formatDateDMY, formatMoney } from '@/lib/format'
import { useAuthStore } from '@/store/authStore'

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none'

const ESTADO: Record<string, string> = {
  Pendiente: 'Pendiente',
  Programado: 'Programado',
  Pagado: 'Pagado',
  Vencido: 'Vencido',
}

const FRECUENCIA: Record<PagoCeco['frecuencia'], string> = {
  unico: 'Único',
  mensual: 'Mensual',
  anual: 'Anual',
}

type FormPago = {
  proveedor: string
  concepto: string
  monto: string
  moneda: 'USD' | 'HNL'
  frecuencia: PagoCeco['frecuencia']
  fecha_vencimiento: string
  documento: string
  estado: 'Pendiente' | 'Programado' | 'Pagado'
  incluye_presupuesto: boolean
  notas: string
}

function vacio(): FormPago {
  return {
    proveedor: '', concepto: '', monto: '', moneda: 'USD', frecuencia: 'unico',
    fecha_vencimiento: '', documento: '', estado: 'Pendiente', incluye_presupuesto: true, notas: '',
  }
}

export function PagosCecoPage() {
  const puedeEditar = useAuthStore((s) => s.hasPermiso('it:gastos:config') || s.hasPermiso('*'))
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [data, setData] = useState<PresentacionCeco | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<FormPago | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchPagosCeco({ anio_actual: anio, anio_anterior: anio - 1, ceco: '6000' }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo armar la presentación')
    } finally {
      setLoading(false)
    }
  }, [anio])

  useEffect(() => { void load() }, [load])

  function abrir(pago?: PagoCeco) {
    if (!pago) {
      setEditId(null)
      setForm(vacio())
      return
    }
    setEditId(pago._id ?? null)
    setForm({
      proveedor: pago.proveedor,
      concepto: pago.concepto,
      monto: String(pago.monto || ''),
      moneda: pago.moneda,
      frecuencia: pago.frecuencia,
      fecha_vencimiento: pago.fecha_vencimiento ?? '',
      documento: pago.documento,
      estado: pago.estado,
      incluye_presupuesto: pago.incluye_presupuesto,
      notas: pago.notas,
    })
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    try {
      await savePagoCeco(editId, {
        proveedor: form.proveedor,
        concepto: form.concepto,
        ceco: '6000',
        monto: Number(form.monto) || 0,
        moneda: form.moneda,
        frecuencia: form.frecuencia,
        fecha_vencimiento: form.fecha_vencimiento || null,
        documento: form.documento,
        estado: form.estado,
        incluye_presupuesto: form.incluye_presupuesto,
        notas: form.notas,
      })
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el pago')
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm('¿Quitar este pago del seguimiento?')) return
    try {
      await deletePagoCeco(id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--navy)]">Pagos pendientes · CECO 6000</h1>
          <p className="text-sm text-muted-foreground">
            Gasto ya contabilizado en SAP más lo que falta por pagar, para la presentación a finanzas y el presupuesto {data?.anio_presupuesto ?? anio + 1}.
          </p>
        </div>
        <div className="flex gap-2">
          <select className={`${selectClass} w-auto`} value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
            {[2025, 2026, 2027, anio].filter((y, i, arr) => arr.indexOf(y) === i).sort().map((y) => (
              <option key={y} value={y}>{y} contra {y - 1}</option>
            ))}
          </select>
          {puedeEditar && (
            <Button className="bg-[var(--lime)] text-[var(--navy)]" onClick={() => abrir()}>
              <Plus className="size-4" /> Pago
            </Button>
          )}
        </div>
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {data?.aviso && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{data.aviso}</p>}
      {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Armando la presentación…</p>}

      {data && (
        <Card className="border-[var(--navy)]/20 bg-[var(--blue-lt)]">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-[var(--navy)]">Resumen para finanzas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-[var(--text)]">
            <p>{data.narrativa}</p>
            <p className="text-xs text-muted-foreground">{data.motivo} Un pago mensual suma doce meses al presupuesto. Uno anual suma su monto. Uno único entra solo si vence en {data.anio_presupuesto}. Los lempiras se informan aparte y no se mezclan con el total en dólares.</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi titulo={`Contabilizado ${data?.anio_anterior ?? ''}`} valor={formatMoney(data?.ejecutado_anterior)} />
        <Kpi titulo={`Contabilizado ${data?.anio_actual ?? ''}`} valor={formatMoney(data?.ejecutado_actual)} sub={`${data?.meses_actual ?? 0} meses`} />
        <Kpi titulo="Corrida anual" valor={formatMoney(data?.anualizado)} />
        <Kpi titulo="Por pagar" valor={formatMoney(data?.caja_pendiente_usd)} sub={`${data?.pagos_abiertos ?? 0} abiertos · ${data?.pagos_vencidos ?? 0} vencidos${data?.caja_pendiente_hnl ? ` · ${formatMoney(data.caja_pendiente_hnl, 'HNL')}` : ''}`} />
        <Kpi titulo={`Presupuesto ${data?.anio_presupuesto ?? ''}`} valor={formatMoney(data?.presupuesto)} sub={`Base ${formatMoney(data?.recomendado_base)} + compromisos ${formatMoney(data?.compromisos_presupuesto)}`} />
      </div>

      {data && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-[var(--navy)]">Ahorro para la presentación</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <Ahorro
              titulo={`Mismos meses vs ${data.anio_anterior}`}
              valor={data.ahorro_periodo}
              detalle="Solo los meses que ya tienen gasto este año."
            />
            <Ahorro
              titulo={`Corrida ${data.anio_actual} vs ${data.anio_anterior} cerrado`}
              valor={data.ahorro_anualizado}
              detalle="Lo que baja o sube el año si se mantiene el ritmo."
            />
            <Ahorro
              titulo={`Presupuesto ${data.anio_presupuesto} vs ${data.anio_anterior}`}
              valor={data.ahorro_presupuesto}
              detalle="Ahorro si finanzas aprueba la cifra propuesta."
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Gasto mensual del CECO 6000</CardTitle></CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.por_mes ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="mes" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="anterior" name={String(data?.anio_anterior ?? 'Anterior')} fill="#1F4E79" />
              <Bar dataKey="actual" name={String(data?.anio_actual ?? 'Actual')} fill="#375623" />
              <Bar dataKey="ahorro" name="Ahorro" fill="#70AD47" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {(data?.por_proveedor.length ?? 0) > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Dónde se fue el gasto contabilizado</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Proveedor</th>
                  <th className="py-2 text-right">{data?.anio_anterior}</th>
                  <th className="py-2 text-right">{data?.anio_actual}</th>
                </tr>
              </thead>
              <tbody>
                {data?.por_proveedor.map((p) => (
                  <tr key={p.proveedor} className="border-b">
                    <td className="py-2">{p.proveedor}</td>
                    <td className="py-2 text-right">{formatMoney(p.anterior)}</td>
                    <td className="py-2 text-right">{formatMoney(p.actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Seguimiento de pagos</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {(data?.pagos.length ?? 0) === 0 && (
            <p className="text-sm text-muted-foreground">Todavía no hay pagos cargados. Agrega facturas, órdenes o cuotas que finanzas aún no ve en SAP.</p>
          )}
          {(data?.pagos.length ?? 0) > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Proveedor</th>
                  <th className="py-2">Concepto</th>
                  <th className="py-2">Documento</th>
                  <th className="py-2">Vence</th>
                  <th className="py-2">Estado</th>
                  <th className="py-2 text-right">Monto</th>
                  <th className="py-2 text-right">Al presupuesto</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {data?.pagos.map((p) => (
                  <tr key={p._id ?? p.documento + p.proveedor} className="border-b">
                    <td className="py-2">{p.proveedor}</td>
                    <td className="py-2">{p.concepto || '—'} <span className="text-xs text-muted-foreground">{FRECUENCIA[p.frecuencia]}</span></td>
                    <td className="py-2">{p.documento || '—'}</td>
                    <td className="py-2">{formatDateDMY(p.fecha_vencimiento)}{p.dias != null && p.estado !== 'Pagado' ? <span className="block text-xs text-muted-foreground">{p.dias < 0 ? `${Math.abs(p.dias)} días de atraso` : `en ${p.dias} días`}</span> : null}</td>
                    <td className="py-2">
                      <span className={p.estado_vista === 'Vencido' ? 'text-red-700' : p.estado === 'Pagado' ? 'text-[var(--lime)]' : ''}>{ESTADO[p.estado_vista]}</span>
                    </td>
                    <td className="py-2 text-right">{formatMoney(p.monto, p.moneda)}</td>
                    <td className="py-2 text-right">{p.incluye_presupuesto ? formatMoney(p.aporte_presupuesto) : 'No'}</td>
                    <td className="py-2 text-right">
                      {puedeEditar && p._id && (
                        <span className="inline-flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => abrir(p)}>Editar</Button>
                          <Button variant="ghost" size="sm" onClick={() => void onDelete(p._id!)}><Trash2 className="size-4" /></Button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={form != null} onOpenChange={(open) => { if (!open) setForm(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editId ? 'Editar pago' : 'Nuevo pago del CECO 6000'}</DialogTitle></DialogHeader>
          {form && (
            <form className="grid gap-3" onSubmit={onSave}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label>Proveedor</Label>
                  <Input required value={form.proveedor} onChange={(e) => setForm({ ...form, proveedor: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Documento</Label>
                  <Input value={form.documento} onChange={(e) => setForm({ ...form, documento: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Concepto</Label>
                <Input value={form.concepto} onChange={(e) => setForm({ ...form, concepto: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label>Monto</Label>
                  <Input type="number" step="0.01" min="0" required value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Moneda</Label>
                  <select className={selectClass} value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value as 'USD' | 'HNL' })}>
                    <option value="USD">USD</option>
                    <option value="HNL">Lempiras</option>
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <Label>Frecuencia</Label>
                  <select className={selectClass} value={form.frecuencia} onChange={(e) => setForm({ ...form, frecuencia: e.target.value as FormPago['frecuencia'] })}>
                    <option value="unico">Único</option>
                    <option value="mensual">Mensual</option>
                    <option value="anual">Anual</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label>Vencimiento</Label>
                  <Input type="date" value={form.fecha_vencimiento} onChange={(e) => setForm({ ...form, fecha_vencimiento: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Estado</Label>
                  <select className={selectClass} value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value as FormPago['estado'] })}>
                    <option>Pendiente</option>
                    <option>Programado</option>
                    <option>Pagado</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.incluye_presupuesto} onChange={(e) => setForm({ ...form, incluye_presupuesto: e.target.checked })} />
                Sumar al presupuesto {data?.anio_presupuesto ?? anio + 1}
              </label>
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

function Ahorro({ titulo, valor, detalle }: { titulo: string; valor: number; detalle: string }) {
  const baja = valor >= 0
  return (
    <div className="rounded-md border bg-white p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className={`text-lg font-semibold ${baja ? 'text-[var(--lime)]' : 'text-red-700'}`}>
        {baja ? 'Ahorro ' : 'Incremento '}{formatMoney(Math.abs(valor))}
      </p>
      <p className="text-xs text-muted-foreground">{detalle}</p>
    </div>
  )
}

function Kpi({ titulo, valor, sub }: { titulo: string; valor: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{titulo}</p>
        <p className="text-lg font-semibold text-[var(--navy)]">{valor}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  )
}
