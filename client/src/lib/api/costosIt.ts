import type { BudgetItSap } from '@/types/budgetIt'
import type { CostosItAnalisisCategoria, CostosItConfig, CostosItDashboard } from '@/types/costosIt'

async function parseError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    return j.error ?? res.statusText
  } catch {
    return res.statusText
  }
}

export async function fetchCostosItConfig(): Promise<CostosItConfig> {
  const res = await fetch('/api/costos-it/config')
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<CostosItConfig>
}

export async function fetchCostosItDashboard(params?: {
  anio_base?: number
  anio_comp?: number
  categoria?: string
  empresa?: string
}): Promise<CostosItDashboard> {
  const q = new URLSearchParams()
  if (params?.anio_base != null) q.set('anio_base', String(params.anio_base))
  if (params?.anio_comp != null) q.set('anio_comp', String(params.anio_comp))
  if (params?.categoria) q.set('categoria', params.categoria)
  if (params?.empresa) q.set('empresa', params.empresa)
  const suffix = q.toString() ? `?${q.toString()}` : ''
  const res = await fetch(`/api/costos-it/dashboard${suffix}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<CostosItDashboard>
}

export async function fetchCostosItAnalisisCategoria(params?: {
  anio?: number
  mes?: number
  empresa?: string
  categoria?: string
}): Promise<CostosItAnalisisCategoria> {
  const q = new URLSearchParams()
  if (params?.anio != null) q.set('anio', String(params.anio))
  if (params?.mes != null) q.set('mes', String(params.mes))
  if (params?.empresa) q.set('empresa', params.empresa)
  if (params?.categoria) q.set('categoria', params.categoria)
  const suffix = q.toString() ? `?${q.toString()}` : ''
  const res = await fetch(`/api/costos-it/analisis-categoria${suffix}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<CostosItAnalisisCategoria>
}

export async function postCostosItCategorizarIA(body?: {
  desde?: string
  hasta?: string
}): Promise<{ ok: boolean; categorizacion: CostosItDashboard['categorizacion']; ultimo_sync: string | null }> {
  const res = await fetch('/api/costos-it/categorizar-ia', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<{
    ok: boolean
    categorizacion: CostosItDashboard['categorizacion']
    ultimo_sync: string | null
  }>
}

export async function putCostosItClasificacion(
  hash: string,
  body: { categoria: string; notas?: string },
): Promise<unknown> {
  const res = await fetch(`/api/costos-it/clasificacion/${encodeURIComponent(hash)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json()
}

export async function refreshCostosItColumnas(): Promise<{
  columnas: string[]
  fields: CostosItConfig['fields']
  valido: boolean
}> {
  const res = await fetch('/api/costos-it/vista-columnas')
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<{
    columnas: string[]
    fields: CostosItConfig['fields']
    valido: boolean
  }>
}

export async function fetchBudgetItSap(params?: {
  anio?: number
  mes?: number
  busqueda?: string
  empresa?: string
}): Promise<BudgetItSap> {
  const q = new URLSearchParams()
  if (params?.anio != null) q.set('anio', String(params.anio))
  if (params?.mes != null) q.set('mes', String(params.mes))
  if (params?.busqueda?.trim()) q.set('busqueda', params.busqueda.trim())
  if (params?.empresa?.trim() && params.empresa !== 'todas') q.set('empresa', params.empresa.trim())
  const suffix = q.toString() ? `?${q.toString()}` : ''
  const res = await fetch(`/api/costos-it/budget-sap${suffix}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<BudgetItSap>
}

export async function fetchGastosPorCuenta(params: {
  anio: number
  mes?: number
  empresa: string
  cuenta: string
}): Promise<import('@/types/budgetIt').GastosPorCuentaResponse> {
  const q = new URLSearchParams()
  q.set('anio', String(params.anio))
  if (params.mes != null) q.set('mes', String(params.mes))
  q.set('empresa', params.empresa)
  q.set('cuenta', params.cuenta)
  const res = await fetch(`/api/costos-it/gastos-por-cuenta?${q}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json()
}

export async function fetchEmpresasMoneda(): Promise<{
  items: Array<{ empresa: string; moneda: 'USD' | 'HNL' }>
}> {
  const res = await fetch('/api/costos-it/empresas-moneda')
  if (!res.ok) throw new Error(await parseError(res))
  return res.json()
}

export type BiCecoPayload = {
  anio_anterior: number
  anio_actual: number
  anio_presupuesto: number
  meses_actual: number
  total_anterior: number
  total_actual: number
  total_anualizado: number
  total_recomendado: number
  variacion_pct: number
  moneda: 'USD'
  empresa: string | null
  empresas: string[]
  vista: string
  por_mes: Array<{ mes: string; anterior: number; actual: number }>
  por_ceco: Array<{
    ceco: string
    monto_anterior: number
    monto_actual: number
    meses_actual: number
    anualizado_actual: number
    recomendado: number
    variacion_pct: number
    accion: 'mantener' | 'subir' | 'bajar' | 'revisar'
    motivo: string
  }>
  contratos_detectados: Array<{
    proveedor: string
    ceco: string
    meses: number
    monto_anterior: number
    monto_actual: number
    monto_anual: number
    registrado: boolean
  }>
  contratos: ContratoGastoIt[]
}

export type ContratoGastoIt = {
  _id: string
  proveedor: string
  ceco: string
  objeto: string
  monto_anual: number
  moneda: 'USD' | 'HNL'
  fecha_inicio?: string | null
  fecha_fin?: string | null
  renovacion_automatica: boolean
  estado: 'Vigente' | 'Por vencer' | 'Vencido' | 'En negociación'
  notas: string
  origen: 'manual' | 'sap'
}

export async function fetchBiCeco(params?: {
  anio_actual?: number
  anio_anterior?: number
  empresa?: string
}): Promise<BiCecoPayload> {
  const q = new URLSearchParams()
  if (params?.anio_actual != null) q.set('anio_actual', String(params.anio_actual))
  if (params?.anio_anterior != null) q.set('anio_anterior', String(params.anio_anterior))
  if (params?.empresa) q.set('empresa', params.empresa)
  const suffix = q.toString() ? `?${q}` : ''
  const res = await fetch(`/api/costos-it/bi-ceco${suffix}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<BiCecoPayload>
}

export async function saveContratoGasto(
  id: string | null,
  body: Partial<ContratoGastoIt>,
): Promise<ContratoGastoIt> {
  const res = await fetch(id ? `/api/costos-it/contratos/${id}` : '/api/costos-it/contratos', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<ContratoGastoIt>
}

export type PagoCeco = {
  _id?: string
  proveedor: string
  concepto: string
  ceco: string
  monto: number
  moneda: 'USD' | 'HNL'
  frecuencia: 'unico' | 'mensual' | 'anual'
  fecha_vencimiento: string | null
  documento: string
  estado: 'Pendiente' | 'Programado' | 'Pagado'
  estado_vista: 'Pendiente' | 'Programado' | 'Pagado' | 'Vencido'
  incluye_presupuesto: boolean
  notas: string
  dias: number | null
  aporte_presupuesto: number
}

export type PresentacionCeco = {
  ceco: string
  anio_anterior: number
  anio_actual: number
  anio_presupuesto: number
  meses_actual: number
  ejecutado_anterior: number
  ejecutado_actual: number
  anualizado: number
  recomendado_base: number
  accion: string
  motivo: string
  pagos_abiertos: number
  pagos_vencidos: number
  caja_pendiente_usd: number
  caja_pendiente_hnl: number
  compromisos_presupuesto: number
  presupuesto: number
  ahorro_periodo: number
  ahorro_anualizado: number
  ahorro_presupuesto: number
  narrativa: string
  por_mes: Array<{ mes: string; anterior: number; actual: number; ahorro: number | null }>
  por_proveedor: Array<{ proveedor: string; anterior: number; actual: number }>
  pagos: PagoCeco[]
  aviso: string | null
  vista?: string
}

export async function fetchPagosCeco(params?: {
  anio_actual?: number
  anio_anterior?: number
  ceco?: string
}): Promise<PresentacionCeco> {
  const q = new URLSearchParams()
  if (params?.anio_actual != null) q.set('anio_actual', String(params.anio_actual))
  if (params?.anio_anterior != null) q.set('anio_anterior', String(params.anio_anterior))
  if (params?.ceco) q.set('ceco', params.ceco)
  const suffix = q.toString() ? `?${q}` : ''
  const res = await fetch(`/api/costos-it/pagos-ceco${suffix}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<PresentacionCeco>
}

export async function savePagoCeco(id: string | null, body: Partial<PagoCeco>): Promise<PagoCeco> {
  const res = await fetch(id ? `/api/costos-it/pagos-ceco/${id}` : '/api/costos-it/pagos-ceco', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<PagoCeco>
}

export async function deletePagoCeco(id: string): Promise<void> {
  const res = await fetch(`/api/costos-it/pagos-ceco/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(await parseError(res))
}

export async function deleteContratoGasto(id: string): Promise<void> {
  const res = await fetch(`/api/costos-it/contratos/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(await parseError(res))
}

export async function saveEmpresasMoneda(
  items: Array<{ empresa: string; moneda: 'USD' | 'HNL' }>,
): Promise<{ items: Array<{ empresa: string; moneda: 'USD' | 'HNL' }> }> {
  const res = await fetch('/api/costos-it/empresas-moneda', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json()
}
