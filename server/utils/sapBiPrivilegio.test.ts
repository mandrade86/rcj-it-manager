import { describe, expect, it } from 'vitest'

import { mensajePrivilegioInsuficiente } from './sapBiGenericQuery.js'

describe('mensajePrivilegioInsuficiente', () => {
  it('dice qué privilegio y sobre qué objeto', () => {
    const msg = mensajePrivilegioInsuficiente('7CAA8D656FB87C47B8DCC51D2051122E', {
      CHECKED_USER_NAME: 'IT_READ',
      PRIVILEGE: 'SELECT',
      SCHEMA_NAME: 'RCJ',
      OBJECT_NAME: 'VW_COSTOS_IT',
      OBJECT_TYPE: 'VIEW',
      IS_MISSING_ANALYTIC_PRIVILEGE: 'FALSE',
    })
    expect(msg).toContain('IT_READ')
    expect(msg).toContain('GRANT SELECT ON RCJ.VW_COSTOS_IT TO IT_READ;')
  })

  it('avisa cuando falta el privilegio analítico', () => {
    const msg = mensajePrivilegioInsuficiente('ABC', {
      CHECKED_USER_NAME: 'IT_READ',
      IS_MISSING_ANALYTIC_PRIVILEGE: 'TRUE',
      SCHEMA_NAME: 'RCJ',
      OBJECT_NAME: 'VW_COSTOS_IT',
    })
    expect(msg).toContain('privilegio analítico')
  })
})