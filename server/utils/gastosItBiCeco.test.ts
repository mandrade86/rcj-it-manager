import { describe, expect, it } from 'vitest'

import { analizarBiCeco } from './gastosItBiCeco.js'

function fila(anio: number, mes: number, monto: number, ceco: string, proveedor = '') {
  return {
    anio,
    fecha: `${anio}-${String(mes).padStart(2, '0')}-15`,
    monto,
    departamento: ceco,
    proveedor,
  }
}

describe('analizarBiCeco', () => {
  it('recomienda la corrida cuando 2026 va arriba de 2025', () => {
    const filas = []
    for (let m = 1; m <= 12; m++) filas.push(fila(2025, m, 100, 'IT-001'))
    for (let m = 1; m <= 12; m++) filas.push(fila(2026, m, 150, 'IT-001'))
    const r = analizarBiCeco(filas, { anioAnterior: 2025, anioActual: 2026, anioPresupuesto: 2027 })
    expect(r.por_ceco[0]?.accion).toBe('subir')
    expect(r.por_ceco[0]?.recomendado).toBe(1800)
    expect(r.total_recomendado).toBe(1800)
  })

  it('no baja el presupuesto si el año en curso está incompleto', () => {
    const filas = [fila(2025, 1, 1200, 'IT-RED'), fila(2026, 1, 50, 'IT-RED')]
    const r = analizarBiCeco(filas, { anioAnterior: 2025, anioActual: 2026, anioPresupuesto: 2027 })
    expect(r.por_ceco[0]?.accion).toBe('revisar')
    expect(r.por_ceco[0]?.recomendado).toBe(1200)
  })

  it('detecta un proveedor recurrente como contrato', () => {
    const filas = []
    for (let m = 1; m <= 8; m++) filas.push(fila(2026, m, 200, 'IT-CLOUD', 'Microsoft'))
    const r = analizarBiCeco(filas, { anioAnterior: 2025, anioActual: 2026, anioPresupuesto: 2027 })
    expect(r.contratos_detectados[0]?.proveedor).toBe('Microsoft')
    expect(r.contratos_detectados[0]?.monto_anual).toBe(2400)
  })
})
