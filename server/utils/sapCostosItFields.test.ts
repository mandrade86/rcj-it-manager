import { describe, expect, it } from 'vitest'

import { cecoEfectivo, suggestCostosItFields } from './sapCostosItFields.js'

describe('centro de costo SAP', () => {
  it('lee las cuatro dimensiones y no se queda solo con la primera', () => {
    const fields = suggestCostosItFields([
      'SubTotal',
      'Descripcion',
      'Centro de costos 1',
      'Centro de costos 2',
      'Centro de costos 3',
      'Centro de costos 4',
    ])
    expect(fields.departamento).toBe('Centro de costos 1')
    expect(fields.ceco_2).toBe('Centro de costos 2')
    expect(fields.ceco_3).toBe('Centro de costos 3')
    expect(fields.ceco_4).toBe('Centro de costos 4')
  })

  it('toma el 6000 aunque la dimensión 1 venga vacía', () => {
    expect(cecoEfectivo('', '', '6000', '')).toBe('6000')
    expect(cecoEfectivo('', '6000', '', '')).toBe('6000')
  })
})
