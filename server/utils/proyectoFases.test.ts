import { describe, expect, it } from 'vitest'

import { esDepartamentoIT, fasePrincipal, normalizeFases } from './proyectoFases.js'

describe('normalizeFases', () => {
  it('acepta lista, número y texto, sin duplicados y ordenado', () => {
    expect(normalizeFases([3, 1, 1, 2])).toEqual([1, 2, 3])
    expect(normalizeFases(2)).toEqual([2])
    expect(normalizeFases('1, 3')).toEqual([1, 3])
  })

  it('descarta valores inválidos y vacíos', () => {
    expect(normalizeFases([0, 4, 'x', null])).toEqual([])
    expect(normalizeFases(null)).toEqual([])
    expect(normalizeFases('')).toEqual([])
  })
})

describe('fasePrincipal', () => {
  it('devuelve la menor fase o null', () => {
    expect(fasePrincipal([2, 3])).toBe(2)
    expect(fasePrincipal([])).toBeNull()
  })
})

describe('esDepartamentoIT', () => {
  it('detecta IT por código o por id EHR 8', () => {
    expect(esDepartamentoIT({ codigo: 'it' })).toBe(true)
    expect(esDepartamentoIT({ codigo: 'DEP-8', ehr_departamento_id: 8 })).toBe(true)
    expect(esDepartamentoIT({ codigo: 'RRHH', ehr_departamento_id: 3 })).toBe(false)
    expect(esDepartamentoIT(null)).toBe(false)
  })
})
