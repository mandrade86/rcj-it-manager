import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Loader2 } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type Fila = {
  _id: string
  nombre: string
  estado: string
  avance: number
  responsable: string
  fases: number[]
  sin_fase: number
  atrasadas: number
  dias_atraso: number
  dias_tarea: number
  resumen: string
  por_fase: Array<{ fase: number; total: number; completadas: number; avance: number }>
  nota: string
}

type Payload = {
  resumen: { proyectos: number; tareas: number; sin_fase: number; atrasadas: number; bloqueados: number }
  alertas_enviadas?: number
  por_fase: Array<{ fase: number; tareas: number; completadas: number; avance: number }>
  proyectos: Fila[]
}

export function AnalisisProyectosPage() {
  const [data, setData] = useState<Payload | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancel = false
    void fetch('/api/proyectos/analisis')
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string }
          throw new Error(body.error || 'No se pudo cargar el análisis')
        }
        return res.json() as Promise<Payload>
      })
      .then((payload) => { if (!cancel) setData(payload) })
      .catch((e: unknown) => { if (!cancel) setError(e instanceof Error ? e.message : 'No se pudo cargar') })
    return () => { cancel = true }
  }, [])

  const chart = (data?.por_fase ?? []).map((f) => ({
    fase: `Fase ${f.fase}`,
    tareas: f.tareas,
    completadas: f.completadas,
  }))

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[var(--navy)]">Análisis de proyectos</h1>
        <p className="text-sm text-muted-foreground">
          Avance por fase, tareas sin fase y vencimientos. Solo visible con acceso total.
        </p>
      </div>
      {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {!data && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Cargando…
        </p>
      )}
      {data && (
        <>
          {(data.alertas_enviadas ?? 0) > 0 && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Se envió una alerta a {data.alertas_enviadas} encargado{data.alertas_enviadas === 1 ? '' : 's'} con proyecto o tareas atrasadas. La ven en Notificaciones.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-5">
            <Kpi titulo="Proyectos" valor={data.resumen.proyectos} />
            <Kpi titulo="Tareas" valor={data.resumen.tareas} />
            <Kpi titulo="Sin fase" valor={data.resumen.sin_fase} />
            <Kpi titulo="Atrasadas" valor={data.resumen.atrasadas} />
            <Kpi titulo="Bloqueados" valor={data.resumen.bloqueados} />
          </div>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[var(--navy)]">Tareas por fase</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="fase" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="tareas" name="Tareas" fill="#002060" radius={4} />
                  <Bar dataKey="completadas" name="Completadas" fill="#70AD47" radius={4} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <div className="overflow-auto rounded-lg border border-border bg-white">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-[var(--navy)] text-xs text-white">
                <tr>
                  <th className="px-3 py-2 font-medium">Proyecto</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                  <th className="px-3 py-2 font-medium">Fases</th>
                  <th className="px-3 py-2 font-medium text-right">Avance</th>
                  <th className="px-3 py-2 font-medium text-right">Días atraso</th>
                  <th className="px-3 py-2 font-medium">Resumen ejecutivo</th>
                </tr>
              </thead>
              <tbody>
                {data.proyectos.map((p) => (
                  <tr key={p._id} className="border-t border-border align-top">
                    <td className="px-3 py-2">
                      <p className="font-medium">{p.nombre}</p>
                      <p className="text-xs text-muted-foreground">{p.responsable}</p>
                    </td>
                    <td className="px-3 py-2">{p.estado}</td>
                    <td className="px-3 py-2 text-xs">
                      {p.por_fase.length === 0 && 'Sin fases'}
                      {p.por_fase.map((f) => (
                        <p key={f.fase}>F{f.fase}: {f.completadas}/{f.total} · {f.avance}%</p>
                      ))}
                      {p.sin_fase > 0 && <p className="text-amber-800">{p.sin_fase} sin fase</p>}
                    </td>
                    <td className="px-3 py-2 text-right">{p.avance}%</td>
                    <td className={`px-3 py-2 text-right ${p.dias_atraso > 0 ? 'font-semibold text-red-700' : ''}`}>
                      {p.dias_atraso > 0 ? p.dias_atraso : '—'}
                      {p.dias_tarea > 0 && (
                        <span className="block text-[10px] font-normal text-muted-foreground">tarea {p.dias_tarea} d</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{p.resumen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function Kpi({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-[var(--text-muted)]">{titulo}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold">{valor}</p>
      </CardContent>
    </Card>
  )
}
