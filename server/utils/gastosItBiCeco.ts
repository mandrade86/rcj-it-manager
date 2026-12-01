/** Comparativo de gasto IT por centro de costo (CECO SAP) y propuesta de presupuesto. */

export type FilaBiCeco = {
  anio: number | null
  fecha: string | null
  monto: number
  departamento: string
  proveedor: string
}

export type RecomendacionCeco = {
  ceco: string
  monto_anterior: number
  monto_actual: number
  meses_actual: number
  anualizado_actual: number
  recomendado: number
  variacion_pct: number
  accion: 'mantener' | 'subir' | 'bajar' | 'revisar'
  motivo: string
}

export type ContratoDetectado = {
  proveedor: string
  ceco: string
  meses: number
  monto_anterior: number
  monto_actual: number
  monto_anual: number
}

export type BiCeco = {
  anio_anterior: number
  anio_actual: number
  anio_presupuesto: number
  meses_actual: number
  total_anterior: number
  total_actual: number
  total_anualizado: number
  total_recomendado: number
  variacion_pct: number
  por_mes: Array<{ mes: string; anterior: number; actual: number }>
  por_ceco: RecomendacionCeco[]
  contratos_detectados: ContratoDetectado[]
}

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

function cecoDe(fila: FilaBiCeco): string {
  const t = fila.departamento.trim()
  return t || 'Sin CECO'
}

function mesDe(fecha: string | null): number | null {
  if (!fecha || fecha.length < 7) return null
  const m = Number(fecha.slice(5, 7))
  return m >= 1 && m <= 12 ? m : null
}

function pct(actual: number, anterior: number): number {
  if (anterior === 0) return actual > 0 ? 100 : 0
  return ((actual - anterior) / anterior) * 100
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100
}

function recomendar(
  ceco: string,
  anterior: number,
  actual: number,
  meses: number,
): RecomendacionCeco {
  const anualizado = meses > 0 ? (actual / meses) * 12 : 0
  const baseCompleta = meses >= 6
  let recomendado = 0
  let accion: RecomendacionCeco['accion'] = 'revisar'
  let motivo = ''

  if (anterior === 0 && anualizado === 0) {
    motivo = 'Sin movimiento en los dos años.'
  } else if (anterior === 0) {
    recomendado = anualizado
    accion = 'subir'
    motivo = `No hubo gasto en el año anterior. Se toma la corrida de ${meses} mes(es).`
  } else if (!baseCompleta) {
    recomendado = anterior
    accion = 'revisar'
    motivo = `El año en curso solo tiene ${meses} mes(es) con movimiento. Se usa el año cerrado para no quedar corto.`
  } else {
    const delta = (anualizado - anterior) / anterior
    if (delta > 0.08) {
      recomendado = anualizado
      accion = 'subir'
      motivo = `La corrida va ${Math.round(delta * 100)}% arriba del año anterior. El presupuesto cubre ese nivel.`
    } else if (delta < -0.08) {
      recomendado = anualizado
      accion = 'bajar'
      motivo = `La corrida va ${Math.round(Math.abs(delta) * 100)}% abajo del año anterior. Se recomienda el nivel ya ejecutado.`
    } else {
      recomendado = Math.max(anterior, anualizado)
      accion = 'mantener'
      motivo = 'Los dos años están alineados. Se toma el mayor para no quedar corto.'
    }
  }

  return {
    ceco,
    monto_anterior: redondear(anterior),
    monto_actual: redondear(actual),
    meses_actual: meses,
    anualizado_actual: redondear(anualizado),
    recomendado: redondear(recomendado),
    variacion_pct: redondear(pct(anualizado || actual, anterior)),
    accion,
    motivo,
  }
}

export function analizarBiCeco(
  filas: FilaBiCeco[],
  opts: { anioAnterior: number; anioActual: number; anioPresupuesto: number },
): BiCeco {
  const { anioAnterior, anioActual, anioPresupuesto } = opts
  const porCeco = new Map<string, { ant: number; act: number; meses: Set<number> }>()
  const porMes = new Map<string, number>()
  const porProveedor = new Map<string, {
    proveedor: string
    ceco: string
    meses: Set<string>
    ant: number
    act: number
  }>()

  for (const f of filas) {
    if (f.anio !== anioAnterior && f.anio !== anioActual) continue
    if (!f.monto) continue
    const ceco = cecoDe(f)
    const g = porCeco.get(ceco) ?? { ant: 0, act: 0, meses: new Set<number>() }
    const mes = mesDe(f.fecha)
    if (f.anio === anioAnterior) g.ant += f.monto
    else {
      g.act += f.monto
      if (mes) g.meses.add(mes)
    }
    porCeco.set(ceco, g)
    if (mes) {
      const key = `${f.anio}|${mes}`
      porMes.set(key, (porMes.get(key) ?? 0) + f.monto)
    }

    const proveedor = f.proveedor.trim()
    if (proveedor) {
      const pk = `${proveedor.toLowerCase()}|${ceco.toLowerCase()}`
      const p = porProveedor.get(pk) ?? { proveedor, ceco, meses: new Set<string>(), ant: 0, act: 0 }
      if (mes) p.meses.add(`${f.anio}-${mes}`)
      if (f.anio === anioAnterior) p.ant += f.monto
      else p.act += f.monto
      porProveedor.set(pk, p)
    }
  }

  const por_ceco = [...porCeco.entries()]
    .map(([ceco, g]) => recomendar(ceco, g.ant, g.act, g.meses.size))
    .filter((r) => r.monto_anterior > 0 || r.monto_actual > 0)
    .sort((a, b) => b.recomendado - a.recomendado)

  const contratos_detectados = [...porProveedor.values()]
    .filter((p) => p.meses.size >= 6 || (p.ant > 0 && p.act > 0 && p.meses.size >= 3))
    .map((p) => {
      const mesesAct = [...p.meses].filter((m) => m.startsWith(String(anioActual))).length
      const anual = mesesAct > 0 ? (p.act / mesesAct) * 12 : p.ant
      return {
        proveedor: p.proveedor,
        ceco: p.ceco,
        meses: p.meses.size,
        monto_anterior: redondear(p.ant),
        monto_actual: redondear(p.act),
        monto_anual: redondear(Math.max(p.ant, anual)),
      }
    })
    .sort((a, b) => b.monto_anual - a.monto_anual)

  const total_anterior = por_ceco.reduce((s, r) => s + r.monto_anterior, 0)
  const total_actual = por_ceco.reduce((s, r) => s + r.monto_actual, 0)
  const total_anualizado = por_ceco.reduce((s, r) => s + r.anualizado_actual, 0)
  const meses_actual = new Set(
    filas.filter((f) => f.anio === anioActual && mesDe(f.fecha)).map((f) => mesDe(f.fecha)),
  ).size

  return {
    anio_anterior: anioAnterior,
    anio_actual: anioActual,
    anio_presupuesto: anioPresupuesto,
    meses_actual,
    total_anterior: redondear(total_anterior),
    total_actual: redondear(total_actual),
    total_anualizado: redondear(total_anualizado),
    total_recomendado: redondear(por_ceco.reduce((s, r) => s + r.recomendado, 0)),
    variacion_pct: redondear(pct(total_actual, total_anterior)),
    por_mes: MESES.map((mes, i) => ({
      mes,
      anterior: redondear(porMes.get(`${anioAnterior}|${i + 1}`) ?? 0),
      actual: redondear(porMes.get(`${anioActual}|${i + 1}`) ?? 0),
    })),
    por_ceco,
    contratos_detectados,
  }
}
