import type { LineaMovil, LineasResumen } from '@/types/lineaMovil'

async function parseError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    return j.error ?? res.statusText
  } catch {
    return res.statusText
  }
}

export async function fetchLineas(params?: {
  q?: string
  asignacion?: string
  vencimiento?: string
  plan?: string
  recomendacion?: string
}): Promise<LineaMovil[]> {
  const q = new URLSearchParams()
  if (params?.q) q.set('q', params.q)
  if (params?.asignacion) q.set('asignacion', params.asignacion)
  if (params?.vencimiento) q.set('vencimiento', params.vencimiento)
  if (params?.plan) q.set('plan', params.plan)
  if (params?.recomendacion) q.set('recomendacion', params.recomendacion)
  const res = await fetch(`/api/lineas${q.toString() ? `?${q}` : ''}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<LineaMovil[]>
}

export async function fetchLineasResumen(): Promise<LineasResumen> {
  const res = await fetch('/api/lineas/resumen')
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<LineasResumen>
}

export async function saveLinea(id: string | null, body: Record<string, unknown>): Promise<LineaMovil> {
  const res = await fetch(id ? `/api/lineas/${id}` : '/api/lineas', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<LineaMovil>
}

export async function deleteLinea(id: string): Promise<void> {
  const res = await fetch(`/api/lineas/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(await parseError(res))
}

export async function recuzarLineas(): Promise<{ asignadas: number; liberadas: number }> {
  const res = await fetch('/api/lineas/recruzar', { method: 'POST' })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<{ asignadas: number; liberadas: number }>
}

export type ImportLineasResult = {
  leidas: number
  creadas: number
  actualizadas: number
  cruzadas: number
  sin_empleado: number
  errores: string[]
}

export async function importarLineas(archivo: File): Promise<ImportLineasResult> {
  const fd = new FormData()
  fd.append('archivo', archivo)
  const res = await fetch('/api/lineas/importar', { method: 'POST', body: fd })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<ImportLineasResult>
}
