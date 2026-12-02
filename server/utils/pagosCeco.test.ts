import { describe, expect, it } from 'vitest'

import { coincideCeco, presentarCeco, type PagoCecoInput } from './pagosCeco.js'

function fila(anio: number, mes: number, monto: number, ceco: string, proveedor = 'SAP') {
  return {
    anio,
    fecha: `${anio}-${String(mes).padStart(2, '0')}-15`,
    monto,
    departamento: ceco,
    proveedor,
  }
}

function pago(partial: Partial<PagoCecoInput>): PagoCecoInput {
  return {
    proveedor: 'Claro',
    concepto: 'Enlace',
    ceco: '6000',
    monto: 100,
    moneda: 'USD',
    frecuencia: 'mensual',
    fecha_vencimiento: '2026-11-01',
    documento: 'FAC-1',
    estado: 'Pendiente',
    incluye_presupuesto: true,
    notas: '',
    ...partial,
  }
}

describe('pagos del CECO 6000', () => {
  it('no confunde 6000 con 60001', () => {
    expect(coincideCeco('6000', '6000')).toBe(true)
    expect(coincideCeco('CC 6000 - IT', '6000')).toBe(true)
    expect(coincideCeco('60001', '6000')).toBe(false)
  })

  it('suma la corrida contabilizada y el compromiso mensual que SAP aún no tiene', () => {
    const filas = []
    for (let m = 1; m <= 12; m++) filas.push(fila(2025, m, 100, '6000'))
    for (let m = 1; m <= 8; m++) filas.push(fila(2026, m, 100, '6000'))
    filas.push(fila(2026, 1, 999, '60001', 'Otro'))
    const r = presentarCeco({
      filas,
      pagos: [pago({ monto: 50 })],
      anioAnterior: 2025,
      anioActual: 2026,
      hoy: '2026-12-01',
    })
    expect(r.ejecutado_anterior).toBe(1200)
    expect(r.ejecutado_actual).toBe(800)
    expect(r.recomendado_base).toBe(1200)
    expect(r.compromisos_presupuesto).toBe(600)
    expect(r.presupuesto).toBe(1800)
    expect(r.ahorro_anualizado).toBe(0)
    expect(r.ahorro_periodo).toBe(0)
    expect(r.ahorro_presupuesto).toBe(-600)
    expect(r.pagos_vencidos).toBe(1)
    expect(r.caja_pendiente_usd).toBe(50)
  })

  it('un pago único entra al presupuesto solo si vence en el año propuesto', () => {
    const base = {
      filas: [fila(2026, 1, 10, '6000')],
      anioAnterior: 2025,
      anioActual: 2026,
      hoy: '2026-12-01',
    }
    const entra = presentarCeco({
      ...base,
      pagos: [pago({ frecuencia: 'unico', monto: 400, fecha_vencimiento: '2027-02-01' })],
    })
    const no = presentarCeco({
      ...base,
      pagos: [pago({ frecuencia: 'unico', monto: 400, fecha_vencimiento: '2026-02-01', estado: 'Pagado' })],
    })
    expect(entra.compromisos_presupuesto).toBe(400)
    expect(no.compromisos_presupuesto).toBe(0)
    expect(no.caja_pendiente_usd).toBe(0)
  })
})
