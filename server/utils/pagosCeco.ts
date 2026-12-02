/** Seguimiento de pagos pendientes de un centro de costo y base del presupuesto siguiente. */

import { analizarBiCeco, type FilaBiCeco } from './gastosItBiCeco.js'

export const CECO_PAGOS_DEFAULT = '6000'

export type FrecuenciaPago = 'unico' | 'mensual' | 'anual'
export type EstadoPago = 'Pendiente' | 'Programado' | 'Pagado'

export type PagoCecoInput = {
  _id?: string
  proveedor: string
  concepto: string
  ceco: string
  monto: number
  moneda: 'USD' | 'HNL'
  frecuencia: FrecuenciaPago
  fecha_vencimiento: string | null
  documento: string
  estado: EstadoPago
  incluye_presupuesto: boolean
  notas: string
}

export type PagoCecoVista = PagoCecoInput & {
  estado_vista: EstadoPago | 'Vencido'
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
  /** Mismos meses del año anterior menos lo contabilizado este año. Positivo = se gastó menos. */
  ahorro_periodo: number
  /** Año anterior cerrado menos la corrida de este año. */
  ahorro_anualizado: number
  /** Año anterior cerrado menos el presupuesto propuesto. Positivo = el presupuesto baja. */
  ahorro_presupuesto: number
  narrativa: string
  por_mes: Array<{ mes: string; anterior: number; actual: number; ahorro: number | null }>
  por_proveedor: Array<{ proveedor: string; anterior: number; actual: number }>
  pagos: PagoCecoVista[]
  cecos_vistos: string[]
  aviso: string | null
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100
}

/** El código del CECO cuenta como token, para no mezclar 6000 con 60001. */
export function coincideCeco(valor: string, codigo: string): boolean {
  const texto = valor.trim()
  const code = codigo.trim()
  if (!texto || !code) return false
  if (texto === code) return true
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^0-9])${escaped}([^0-9]|$)`).test(texto)
}

function dia(fecha: string | null): string | null {
  if (!fecha) return null
  const d = fecha.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null
}

function anioDe(fecha: string | null): number | null {
  const d = dia(fecha)
  if (!d) return null
  return Number(d.slice(0, 4))
}

function diasEntre(hoy: string, fecha: string): number {
  const a = Date.parse(`${hoy}T00:00:00Z`)
  const b = Date.parse(`${fecha}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000)
}

/** Monto anual en USD que este pago suma al presupuesto. Lo pagado y lo en lempiras no entra. */
export function aportePresupuesto(pago: PagoCecoInput, anioPresupuesto: number): number {
  if (pago.estado === 'Pagado' || !pago.incluye_presupuesto || pago.moneda !== 'USD') return 0
  const monto = Number(pago.monto) || 0
  if (monto <= 0) return 0
  if (pago.frecuencia === 'mensual') return redondear(monto * 12)
  if (pago.frecuencia === 'anual') return redondear(monto)
  const anio = anioDe(pago.fecha_vencimiento)
  return anio === anioPresupuesto ? redondear(monto) : 0
}

function money(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function presentarCeco(opts: {
  filas: FilaBiCeco[]
  pagos: PagoCecoInput[]
  ceco?: string
  anioAnterior: number
  anioActual: number
  hoy: string
  avisoSap?: string | null
}): PresentacionCeco {
  const ceco = (opts.ceco || CECO_PAGOS_DEFAULT).trim()
  const anioPresupuesto = opts.anioActual + 1
  const propias = opts.filas.filter((f) => coincideCeco(f.departamento, ceco))
  const analisis = analizarBiCeco(propias, {
    anioAnterior: opts.anioAnterior,
    anioActual: opts.anioActual,
    anioPresupuesto,
  })
  const rec = analisis.por_ceco[0]

  const pagos: PagoCecoVista[] = opts.pagos
    .filter((p) => coincideCeco(p.ceco, ceco))
    .map((p) => {
      const fecha = dia(p.fecha_vencimiento)
      const dias = fecha ? diasEntre(opts.hoy, fecha) : null
      const vencido = p.estado !== 'Pagado' && dias != null && dias < 0
      return {
        ...p,
        fecha_vencimiento: fecha,
        estado_vista: vencido ? 'Vencido' : p.estado,
        dias,
        aporte_presupuesto: aportePresupuesto(p, anioPresupuesto),
      }
    })
    .sort((a, b) => {
      if (a.estado === 'Pagado' && b.estado !== 'Pagado') return 1
      if (b.estado === 'Pagado' && a.estado !== 'Pagado') return -1
      return (a.fecha_vencimiento ?? '9999').localeCompare(b.fecha_vencimiento ?? '9999')
    })

  const abiertos = pagos.filter((p) => p.estado !== 'Pagado')
  const cajaUsd = abiertos.filter((p) => p.moneda === 'USD').reduce((s, p) => s + p.monto, 0)
  const cajaHnl = abiertos.filter((p) => p.moneda === 'HNL').reduce((s, p) => s + p.monto, 0)
  const compromisos = pagos.reduce((s, p) => s + p.aporte_presupuesto, 0)
  const base = rec?.recomendado ?? 0
  const presupuesto = redondear(base + compromisos)

  const porProveedor = new Map<string, { proveedor: string; anterior: number; actual: number }>()
  for (const f of propias) {
    const nombre = f.proveedor.trim() || 'Sin proveedor'
    const g = porProveedor.get(nombre) ?? { proveedor: nombre, anterior: 0, actual: 0 }
    if (f.anio === opts.anioAnterior) g.anterior += f.monto
    else if (f.anio === opts.anioActual) g.actual += f.monto
    porProveedor.set(nombre, g)
  }

  const cecos = [...new Set(opts.filas.map((f) => f.departamento.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es'))
    .slice(0, 12)

  let aviso: string | null = opts.avisoSap?.trim() || null
  if (!aviso && opts.filas.length > 0 && propias.length === 0) {
    aviso = `SAP no trae movimientos con el centro de costo ${ceco}. Los nombres vistos son: ${cecos.join(', ') || 'ninguno'}.`
  }

  const ultimoMes = analisis.por_mes.reduce((max, p, i) => (p.actual > 0 ? i : max), -1)
  const por_mes = analisis.por_mes.map((p, i) => ({
    ...p,
    ahorro: i <= ultimoMes ? redondear(p.anterior - p.actual) : null,
  }))
  const ahorro_periodo = redondear(por_mes.reduce((s, p) => s + (p.ahorro ?? 0), 0))
  const ahorro_anualizado = redondear(analisis.total_anterior - analisis.total_anualizado)
  const ahorro_presupuesto = redondear(analisis.total_anterior - presupuesto)

  const vencidos = abiertos.filter((p) => p.estado_vista === 'Vencido').length
  const fraseAhorro = ahorro_anualizado >= 0
    ? `La corrida de ${opts.anioActual} ahorra USD ${money(ahorro_anualizado)} frente al año ${opts.anioAnterior} cerrado.`
    : `La corrida de ${opts.anioActual} va USD ${money(Math.abs(ahorro_anualizado))} arriba del año ${opts.anioAnterior} cerrado.`
  const frasePresupuesto = ahorro_presupuesto >= 0
    ? `El presupuesto ${anioPresupuesto} deja un ahorro de USD ${money(ahorro_presupuesto)} contra ${opts.anioAnterior}.`
    : `El presupuesto ${anioPresupuesto} queda USD ${money(Math.abs(ahorro_presupuesto))} arriba de ${opts.anioAnterior}.`
  const narrativa = [
    `Centro de costo ${ceco}.`,
    `En ${opts.anioAnterior} se contabilizaron USD ${money(analisis.total_anterior)}.`,
    `En ${opts.anioActual} van USD ${money(analisis.total_actual)} en ${analisis.meses_actual} mes(es), una corrida de USD ${money(analisis.total_anualizado)}.`,
    rec?.motivo ?? 'Todavía no hay gasto contabilizado de este centro de costo.',
    `Hay ${abiertos.length} pago(s) abierto(s) por USD ${money(cajaUsd)}${cajaHnl > 0 ? ` y Lps ${money(cajaHnl)}` : ''}, ${vencidos} vencido(s).`,
    fraseAhorro,
    frasePresupuesto,
    `El presupuesto ${anioPresupuesto} propuesto es USD ${money(presupuesto)}: USD ${money(base)} de la corrida más USD ${money(compromisos)} de compromisos que aún no están en SAP.`,
  ].join(' ')

  return {
    ceco,
    anio_anterior: opts.anioAnterior,
    anio_actual: opts.anioActual,
    anio_presupuesto: anioPresupuesto,
    meses_actual: analisis.meses_actual,
    ejecutado_anterior: analisis.total_anterior,
    ejecutado_actual: analisis.total_actual,
    anualizado: analisis.total_anualizado,
    recomendado_base: redondear(base),
    accion: rec?.accion ?? 'revisar',
    motivo: rec?.motivo ?? 'Sin movimiento contabilizado.',
    pagos_abiertos: abiertos.length,
    pagos_vencidos: vencidos,
    caja_pendiente_usd: redondear(cajaUsd),
    caja_pendiente_hnl: redondear(cajaHnl),
    compromisos_presupuesto: redondear(compromisos),
    presupuesto,
    ahorro_periodo,
    ahorro_anualizado,
    ahorro_presupuesto,
    narrativa,
    por_mes,
    por_proveedor: [...porProveedor.values()]
      .map((p) => ({ ...p, anterior: redondear(p.anterior), actual: redondear(p.actual) }))
      .sort((a, b) => b.actual + b.anterior - (a.actual + a.anterior))
      .slice(0, 8),
    pagos,
    cecos_vistos: cecos,
    aviso,
  }
}
