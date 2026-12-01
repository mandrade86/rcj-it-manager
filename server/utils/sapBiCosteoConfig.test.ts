import { describe, expect, it } from 'vitest'

import { quoteColumn } from './sapBiCosteoConfig.js'

describe('quoteColumn', () => {
  it('entrecomilla columnas SAP con espacios', () => {
    expect(quoteColumn('Centro de costos 1', 'departamento', 'hana')).toBe('"Centro de costos 1"')
    expect(quoteColumn('Centro de costos 1', 'departamento', 'mssql')).toBe('[Centro de costos 1]')
  })

  it('rechaza comillas dentro del nombre', () => {
    expect(() => quoteColumn('Centro "1"', 'departamento', 'hana')).toThrow(/departamento/)
  })
})