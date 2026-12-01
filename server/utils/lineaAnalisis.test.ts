import { describe, expect, it } from 'vitest'

import { recomendarLinea, unidadDeNegocio } from './lineaAnalisis.js'

describe('recomendarLinea', () => {
  it('no cancela si la usa un activo', () => {
    expect(recomendarLinea({
      tieneEmpleado: true, activo: true, situacion: 'vencida', estadoContrato: 'ACTIVO',
    }).codigo).toBe('no_cancelar')
  })

  it('marca cancelar las que nadie usa y ya vencieron o vencen pronto', () => {
    expect(recomendarLinea({
      tieneEmpleado: false, activo: null, situacion: 'vencida', estadoContrato: 'ACTIVO',
    }).codigo).toBe('cancelar')
    expect(recomendarLinea({
      tieneEmpleado: false, activo: null, situacion: 'por_vencer', estadoContrato: 'ACTIVO',
    }).codigo).toBe('cancelar')
  })

  it('no cancela una línea vigente sin dueño', () => {
    expect(recomendarLinea({
      tieneEmpleado: false, activo: null, situacion: 'vigente', estadoContrato: 'ACTIVO',
    }).codigo).toBe('no_cancelar')
  })
})

describe('unidadDeNegocio', () => {
  it('usa el nombre del EHR y, si no viene, el empresaId', () => {
    const empresas = new Map<number, string>([[1, 'Tecno Supplier']])
    expect(unidadDeNegocio({
      datos_externos: { unidadNegocio: 'Logística' },
    }, empresas)).toBe('Logística')
    expect(unidadDeNegocio({
      datos_externos: { empresaId: 1 },
    }, empresas)).toBe('Tecno Supplier')
    expect(unidadDeNegocio(null, empresas)).toBe('Sin unidad de negocio')
  })
})
