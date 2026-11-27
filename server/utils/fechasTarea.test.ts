import { describe, expect, it } from 'vitest'

import { aplicarFechasAlCrear, isoDia } from './fechasTarea.js'

describe('aplicarFechasAlCrear', () => {
  it('usa el fin del proyecto como fin por defecto', () => {
    const body: Record<string, unknown> = {}
    aplicarFechasAlCrear(body, '2026-03-01', '2026-08-31')
    expect(isoDia(body.fecha_inicio)).toBe('2026-03-01')
    expect(isoDia(body.fecha_fin)).toBe('2026-08-31')
    expect(body.duracion_dias).toBe(184)
  })

  it('respeta un fin explícito', () => {
    const body: Record<string, unknown> = { fecha_fin: '2026-04-10' }
    aplicarFechasAlCrear(body, '2026-03-01', '2026-08-31')
    expect(isoDia(body.fecha_fin)).toBe('2026-04-10')
  })

  it('respeta la duración antes que el fin del proyecto', () => {
    const body: Record<string, unknown> = { duracion_dias: 5 }
    aplicarFechasAlCrear(body, '2026-03-01', '2026-08-31')
    expect(isoDia(body.fecha_fin)).toBe('2026-03-05')
  })

  it('ignora el fin del proyecto si es anterior al inicio de la tarea', () => {
    const body: Record<string, unknown> = { fecha_inicio: '2026-09-01' }
    aplicarFechasAlCrear(body, '2026-03-01', '2026-08-31')
    expect(body.fecha_fin).toBeUndefined()
  })
})
