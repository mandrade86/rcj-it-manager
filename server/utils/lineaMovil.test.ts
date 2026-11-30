import { describe, expect, it } from 'vitest'

import { claveTelefono, formatearNumero, parseFechaLinea, situacionVencimiento, soloDigitos } from './lineaMovil.js'

describe('cruce de teléfono', () => {
  it('iguala el número del operador con el del maestro', () => {
    expect(claveTelefono('50494416168')).toBe('94416168')
    expect(claveTelefono('9441-6168')).toBe('94416168')
    expect(claveTelefono('+504 9441 6168')).toBe(claveTelefono('94416168'))
  })

  it('formatea para mostrar', () => {
    expect(formatearNumero('50494416168')).toBe('504 9441-6168')
    expect(soloDigitos('504 9441-6168')).toBe('50494416168')
  })
})

describe('fechas del reporte', () => {
  it('lee M/D/YY del Excel', () => {
    const d = parseFechaLinea('4/24/28')
    expect(d?.getFullYear()).toBe(2028)
    expect(d?.getMonth()).toBe(3)
    expect(d?.getDate()).toBe(24)
  })

  it('clasifica vencida, por vencer y vigente', () => {
    const hoy = new Date(2026, 10, 30)
    expect(situacionVencimiento(new Date(2026, 3, 24), hoy)).toBe('vencida')
    expect(situacionVencimiento(new Date(2027, 0, 15), hoy)).toBe('por_vencer')
    expect(situacionVencimiento(new Date(2028, 3, 24), hoy)).toBe('vigente')
    expect(situacionVencimiento(null, hoy)).toBe('sin_fecha')
  })
})
