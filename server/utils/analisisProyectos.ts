import { normalizeFases } from './proyectoFases.js'

export type ProyectoAnalisisIn = {
  _id: string
  nombre: string
  estado?: string
  porcentaje_avance?: number
  fase?: number | null
  fases?: number[] | null
  fecha_fin?: Date | string | null
  responsable?: string | null
  usuario_id?: unknown
}

export type TareaAnalisisIn = {
  proyecto_id?: string | null
  fase?: number | null
  estado?: string
  porcentaje?: number
  fecha_fin?: Date | string | null
}

export type AnalisisProyectoFila = {
  _id: string
  nombre: string
  estado: string
  avance: number
  responsable: string
  fases: number[]
  sin_fase: number
  atrasadas: number
  /** Días que el fin del proyecto lleva vencido. 0 si sigue a tiempo o está cerrado. */
  dias_atraso: number
  /** Mayor atraso entre las tareas abiertas del proyecto. */
  dias_tarea: number
  resumen: string
  encargado_id: string | null
  por_fase: Array<{ fase: number; total: number; completadas: number; avance: number }>
  nota: string
}

function dia(value: Date | string | null | undefined): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

function diasDeAtraso(fin: string, hoy: string): number {
  if (!fin || !hoy || fin >= hoy) return 0
  const a = Date.parse(`${fin}T00:00:00Z`)
  const b = Date.parse(`${hoy}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

function avanceDe(tareas: TareaAnalisisIn[]): number {
  if (!tareas.length) return 0
  const sum = tareas.reduce((s, t) => s + Math.min(100, Math.max(0, t.porcentaje ?? 0)), 0)
  return Math.round(sum / tareas.length)
}

export function analizarProyectos(
  proyectos: ProyectoAnalisisIn[],
  tareas: TareaAnalisisIn[],
  hoy = new Date(),
) {
  const hoyIso = dia(hoy)
  const porProyecto = new Map<string, TareaAnalisisIn[]>()
  for (const t of tareas) {
    const id = String(t.proyecto_id ?? '')
    if (!id) continue
    const list = porProyecto.get(id) ?? []
    list.push(t)
    porProyecto.set(id, list)
  }

  const filas: AnalisisProyectoFila[] = proyectos.map((p) => {
    const fases = normalizeFases(p.fases?.length ? p.fases : p.fase)
    const propias = porProyecto.get(String(p._id)) ?? []
    const por_fase = fases.map((fase) => {
      const deFase = propias.filter((t) => t.fase === fase)
      const completadas = deFase.filter((t) => t.estado === 'Completado').length
      return { fase, total: deFase.length, completadas, avance: avanceDe(deFase) }
    })
    const sin_fase = propias.filter((t) => t.fase == null || !fases.includes(Number(t.fase))).length
    const cerrado = p.estado === 'Completado' || p.estado === 'Cancelado'
    const atrasosTarea = propias
      .filter((t) => t.estado !== 'Completado' && t.estado !== 'Cancelado')
      .map((t) => diasDeAtraso(dia(t.fecha_fin), hoyIso))
    const dias_tarea = atrasosTarea.reduce((m, d) => Math.max(m, d), 0)
    const atrasadas = atrasosTarea.filter((d) => d > 0).length
    const dias_atraso = cerrado ? 0 : diasDeAtraso(dia(p.fecha_fin), hoyIso)
    const notas: string[] = []
    if (p.estado === 'Bloqueado') notas.push('El proyecto está bloqueado.')
    const vacias = por_fase.filter((f) => f.total === 0).map((f) => f.fase)
    if (vacias.length) notas.push(`La fase ${vacias.join(' y ')} no tiene tareas.`)
    if (sin_fase) notas.push(`${sin_fase} tarea${sin_fase === 1 ? '' : 's'} sin fase asignada.`)
    if (atrasadas) notas.push(`${atrasadas} tarea${atrasadas === 1 ? '' : 's'} con fecha fin vencida.`)
    if (dias_atraso > 0) notas.push(`El proyecto lleva ${dias_atraso} día${dias_atraso === 1 ? '' : 's'} de atraso.`)
    if (!notas.length) notas.push('Las fases tienen tareas y no hay vencimientos abiertos.')
    const encargado = p.responsable?.trim() || 'Sin encargado'
    const resumenPartes = [
      `${p.nombre} está ${p.estado || 'planificado'}, con ${p.porcentaje_avance ?? avanceDe(propias)}% de avance.`,
      dias_atraso > 0
        ? `Lleva ${dias_atraso} día${dias_atraso === 1 ? '' : 's'} de atraso respecto a su fecha fin.`
        : 'La fecha fin del proyecto sigue vigente.',
      atrasadas
        ? `${atrasadas} tarea${atrasadas === 1 ? '' : 's'} vencida${atrasadas === 1 ? '' : 's'}${dias_tarea ? `, la más antigua con ${dias_tarea} día${dias_tarea === 1 ? '' : 's'}` : ''}.`
        : 'No hay tareas abiertas vencidas.',
      `Encargado: ${encargado}.`,
    ]
    return {
      _id: String(p._id),
      nombre: p.nombre,
      estado: p.estado || 'Planificado',
      avance: p.porcentaje_avance ?? avanceDe(propias),
      responsable: encargado,
      fases,
      sin_fase,
      atrasadas,
      dias_atraso,
      dias_tarea,
      resumen: resumenPartes.join(' '),
      encargado_id: p.usuario_id != null ? String(p.usuario_id) : null,
      por_fase,
      nota: notas.join(' '),
    }
  })

  const porFase = [1, 2, 3].map((fase) => {
    const deFase = tareas.filter((t) => t.fase === fase)
    return {
      fase,
      tareas: deFase.length,
      completadas: deFase.filter((t) => t.estado === 'Completado').length,
      avance: avanceDe(deFase),
    }
  })

  return {
    resumen: {
      proyectos: proyectos.length,
      tareas: tareas.length,
      sin_fase: tareas.filter((t) => t.fase == null).length,
      atrasadas: filas.reduce((s, f) => s + f.atrasadas, 0),
      bloqueados: filas.filter((f) => f.estado === 'Bloqueado').length,
    },
    por_fase: porFase,
    proyectos: filas.sort((a, b) => b.dias_atraso - a.dias_atraso || b.atrasadas - a.atrasadas || a.nombre.localeCompare(b.nombre, 'es')),
  }
}
