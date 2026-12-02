import { describe, expect, it } from 'vitest'

import { analizarProyectos } from './analisisProyectos.js'

describe('analizarProyectos', () => {
  it('marca fases vacías y tareas sin fase', () => {
    const r = analizarProyectos(
      [{ _id: 'P1', nombre: 'Red', estado: 'Activo', fases: [1, 2], porcentaje_avance: 10 }],
      [
        { proyecto_id: 'P1', fase: 1, estado: 'Completado', porcentaje: 100 },
        { proyecto_id: 'P1', fase: null, estado: 'Pendiente', porcentaje: 0, fecha_fin: '2020-01-01' },
      ],
      new Date('2026-12-01'),
    )
    expect(r.proyectos[0]?.por_fase.find((f) => f.fase === 2)?.total).toBe(0)
    expect(r.proyectos[0]?.sin_fase).toBe(1)
    expect(r.proyectos[0]?.nota).toMatch(/fase 2/)
    expect(r.proyectos[0]?.nota).toMatch(/sin fase/)
    expect(r.proyectos[0]?.dias_tarea).toBeGreaterThan(0)
    expect(r.proyectos[0]?.resumen).toMatch(/Encargado/)
    expect(r.resumen.atrasadas).toBe(1)
  })
})