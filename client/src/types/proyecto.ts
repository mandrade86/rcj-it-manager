import type { DepartamentoDoc } from './departamento'
import type { EmpresaDoc } from './empresa'
import type { KpiDoc } from './kpi'

export type ProyectoEje = string

export type ProyectoFase = 1 | 2 | 3 | null

export const FASES_PROYECTO = [1, 2, 3] as const

/** Sistema de IT poblado en `sistema_ids`. */
export type SistemaMini = {
  _id: string
  nombre: string
  estado?: 'stable' | 'warning' | 'legacy'
  stack?: string
  activo?: boolean
}

export type ProyectoPrioridad = 'Alta' | 'Media' | 'Baja'

export const PROYECTO_ESTADOS = [
  'Idea',
  'Planificado',
  'En revisión',
  'Aprobado',
  'En progreso',
  'Bloqueado',
  'En pausa',
  'Completado',
  'Cancelado',
] as const

export type ProyectoEstado = (typeof PROYECTO_ESTADOS)[number]

export type ProyectoTipo = 'individual' | 'departamental'

export type ProyectoParticipanteRol = 'editor' | 'lectura'

export type ProyectoParticipante = {
  _id?: string
  usuario_id: string | UsuarioMini
  rol: ProyectoParticipanteRol
  agregado_en?: string
}

export type ProyectoAcceso = {
  puede_editar: boolean
  puede_gestionar_participantes: boolean
  rol_participante?: ProyectoParticipanteRol | null
  es_propietario?: boolean
}

export type UsuarioMini = {
  _id: string
  nombre: string
  email?: string
  empleado_id?: string | null
}

/** Empresa poblada en `empresa_ids` (subset de EmpresaDoc). */
export type EmpresaMini = Pick<EmpresaDoc, '_id' | 'codigo' | 'nombre' | 'color' | 'activo'>

export type ProyectoCambio = {
  fecha: string
  de?: string | null
  a: string
  usuario_id?: string | UsuarioMini | null
  usuario_nombre?: string | null
  comentario?: string | null
}

export type Proyecto = {
  _id: string
  nombre: string
  descripcion?: string | null
  eje?: ProyectoEje | null
  fase?: ProyectoFase
  /** Un proyecto puede abarcar varias fases. */
  fases?: number[] | null
  /** Sistemas de IT (solo proyectos del área de IT). */
  sistema_ids?: (string | SistemaMini)[] | null
  tipo?: ProyectoTipo
  usuario_id?: string | UsuarioMini | null
  departamento_id?: string | DepartamentoDoc | null
  /** IDs o documentos poblados de empresas del grupo involucradas. */
  empresa_ids?: (string | EmpresaMini)[] | null
  responsable?: string | null
  fecha_inicio?: string | null
  fecha_fin?: string | null
  prioridad: ProyectoPrioridad
  estado: ProyectoEstado
  /** KPI del catálogo del departamento (`/api/kpis`). */
  kpi_id?: string | KpiDoc | null
  meta_kpi?: string | null
  porcentaje_avance: number
  /** Envelope presupuestario del proyecto. */
  presupuesto_planificado?: number | null
  /** Σ montos asignados a tareas (auto). */
  presupuesto_asignado?: number | null
  /** Σ ejecutado estimado desde tareas (auto). */
  presupuesto_ejecutado?: number | null
  moneda_presupuesto?: 'HNL' | 'USD' | null
  presupuesto_notas?: string | null
  notas?: string | null
  historial?: ProyectoCambio[]
  participantes?: ProyectoParticipante[]
  acceso?: ProyectoAcceso
  createdAt?: string
  updatedAt?: string
  riesgo?: RiesgoProyecto
  hitos?: ProyectoHito[]
  incidencias?: ProyectoIncidencia[]
  documentos?: ProyectoDocumento[]
}

export type ProyectoHito = {
  _id?: string
  nombre: string
  fecha?: string | null
  hecho?: boolean
}

export type ProyectoIncidencia = {
  _id?: string
  titulo: string
  detalle?: string
  estado?: 'Abierta' | 'En curso' | 'Cerrada'
  fecha?: string | null
}

export type ProyectoDocumento = {
  _id?: string
  nombre: string
  enlace?: string
  notas?: string
}

/** Fases del proyecto (únicas y ordenadas); incluye la `fase` legacy si no hay `fases`. */
export function proyectoFases(p: Pick<Proyecto, 'fase' | 'fases'>): number[] {
  const set = new Set<number>()
  for (const f of p.fases ?? []) if ((FASES_PROYECTO as readonly number[]).includes(f)) set.add(f)
  if (!set.size && p.fase != null && (FASES_PROYECTO as readonly number[]).includes(p.fase)) set.add(p.fase)
  return [...set].sort((a, b) => a - b)
}

/** «F1·F2», o '' si no tiene fases. */
export function proyectoFasesLabel(p: Pick<Proyecto, 'fase' | 'fases'>): string {
  return proyectoFases(p).map((f) => `F${f}`).join('·')
}

export function proyectoSistemasDocs(p: Proyecto): SistemaMini[] {
  return (p.sistema_ids ?? []).filter(
    (x): x is SistemaMini => typeof x === 'object' && x != null && '_id' in x,
  )
}

export function proyectoSistemaIdList(p: Proyecto): string[] {
  const docs = proyectoSistemasDocs(p)
  if (docs.length) return docs.map((s) => s._id)
  return (p.sistema_ids ?? []).filter((x): x is string => typeof x === 'string' && x.length > 0)
}

/** Departamento de TI: código `IT` o id EHR 8. */
export function departamentoEsIT(
  d: Pick<DepartamentoDoc, 'codigo' | 'ehr_departamento_id'> | null | undefined,
): boolean {
  if (!d) return false
  return d.codigo?.trim().toUpperCase() === 'IT' || Number(d.ehr_departamento_id) === 8
}

/** % de consumo del presupuesto (ejecutado / planificado). */
export function proyectoPresupuestoConsumoPct(p: Proyecto): number | null {
  const plan = p.presupuesto_planificado
  const ejec = p.presupuesto_ejecutado
  if (plan == null || !Number.isFinite(plan) || plan <= 0) return null
  if (ejec == null || !Number.isFinite(ejec)) return null
  return (ejec / plan) * 100
}

/** % del envelope ya repartido en tareas (asignado / planificado). */
export function proyectoPresupuestoAsignacionPct(p: Proyecto): number | null {
  const plan = p.presupuesto_planificado
  const asg = p.presupuesto_asignado
  if (plan == null || !Number.isFinite(plan) || plan <= 0) return null
  if (asg == null || !Number.isFinite(asg)) return null
  return (asg / plan) * 100
}

export function proyectoPresupuestoDisponible(p: Proyecto): number | null {
  const plan = p.presupuesto_planificado
  if (plan == null || !Number.isFinite(plan)) return null
  const asg = p.presupuesto_asignado ?? 0
  return Math.round((plan - asg) * 100) / 100
}

export function proyectoTienePresupuesto(p: Proyecto): boolean {
  return (
    (p.presupuesto_planificado != null && Number.isFinite(p.presupuesto_planificado))
    || (p.presupuesto_asignado != null && Number.isFinite(p.presupuesto_asignado) && p.presupuesto_asignado > 0)
    || (p.presupuesto_ejecutado != null && Number.isFinite(p.presupuesto_ejecutado) && p.presupuesto_ejecutado > 0)
  )
}

export function proyectoOwnerId(p: Proyecto): string | null {
  const u = p.usuario_id
  if (!u) return null
  if (typeof u === 'string') return u
  return u._id
}

export function participanteUsuarioId(p: ProyectoParticipante): string | null {
  const u = p.usuario_id
  if (!u) return null
  if (typeof u === 'string') return u
  return u._id
}

export function participanteUsuarioNombre(p: ProyectoParticipante): string {
  const u = p.usuario_id
  if (!u || typeof u === 'string') return ''
  return u.nombre
}

export function proyectoPuedeEditar(p: Proyecto): boolean {
  return p.acceso?.puede_editar ?? false
}

export function proyectoPuedeGestionarParticipantes(p: Proyecto): boolean {
  return p.acceso?.puede_gestionar_participantes ?? false
}

export function rolParticipanteLabel(rol: ProyectoParticipanteRol): string {
  return rol === 'editor' ? 'Editor' : 'Solo lectura'
}

function idDeRef(raw: unknown): string | null {
  if (!raw) return null
  if (typeof raw === 'string') return raw
  if (typeof raw === 'object' && '_id' in raw && (raw as { _id?: unknown })._id) {
    return String((raw as { _id: unknown })._id)
  }
  return null
}

/** Empleados del propietario y de los participantes. Solo ellos se asignan en las tareas. */
export function empleadoIdsDelEquipo(p: Proyecto): string[] {
  const ids = new Set<string>()
  const takeUser = (u: Proyecto['usuario_id']) => {
    if (!u || typeof u === 'string') return
    const id = idDeRef(u.empleado_id)
    if (id) ids.add(id)
  }
  takeUser(p.usuario_id)
  for (const part of p.participantes ?? []) takeUser(part.usuario_id)
  return [...ids]
}

export function proyectoOwnerName(p: Proyecto): string {
  const u = p.usuario_id
  if (!u) return ''
  if (typeof u === 'string') return ''
  return u.nombre
}

export function proyectoDeptId(p: Proyecto): string | null {
  const d = p.departamento_id
  if (!d) return null
  if (typeof d === 'string') return d
  return d._id
}

export function proyectoKpiId(p: Proyecto): string | null {
  const k = p.kpi_id
  if (!k) return null
  if (typeof k === 'string') return k
  return k._id
}

export function proyectoKpiDoc(p: Proyecto): KpiDoc | null {
  const k = p.kpi_id
  if (!k || typeof k === 'string') return null
  return k as KpiDoc
}

export function proyectoDeptDoc(p: Proyecto): DepartamentoDoc | null {
  const d = p.departamento_id
  if (!d || typeof d === 'string') return null
  return d as DepartamentoDoc
}

export function proyectoEmpresasDocs(p: Proyecto): EmpresaMini[] {
  const raw = p.empresa_ids
  if (!raw?.length) return []
  return raw.filter((x): x is EmpresaMini => typeof x === 'object' && x != null && '_id' in x)
}

/** IDs de empresa (poblados o sólo ObjectId string). */
export function proyectoEmpresaIdList(p: Proyecto): string[] {
  const docs = proyectoEmpresasDocs(p)
  if (docs.length) return docs.map((e) => e._id)
  const raw = p.empresa_ids
  if (!raw?.length) return []
  return raw.filter((x): x is string => typeof x === 'string' && x.length > 0)
}

export function proyectoEmpresasLabel(p: Proyecto): string {
  const docs = proyectoEmpresasDocs(p)
  if (docs.length) return docs.map((e) => e.nombre).join(', ')
  const raw = p.empresa_ids
  const n = raw?.filter((x) => typeof x === 'string').length ?? 0
  if (n > 0) return `${n} empresa(s)`
  return ''
}

/** Color asociado al estado para badges. */
export function estadoColor(estado: ProyectoEstado): string {
  switch (estado) {
    case 'Idea': return 'bg-gray-100 text-gray-700 border-gray-300'
    case 'Planificado': return 'bg-blue-50 text-blue-700 border-blue-200'
    case 'En revisión': return 'bg-amber-50 text-amber-700 border-amber-200'
    case 'Aprobado': return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'En progreso': return 'bg-[var(--lime-lt)] text-[var(--navy)] border-[var(--lime)]/40'
    case 'Bloqueado': return 'bg-red-50 text-red-700 border-red-200'
    case 'En pausa': return 'bg-yellow-50 text-yellow-700 border-yellow-200'
    case 'Completado': return 'bg-green-100 text-green-800 border-green-300'
    case 'Cancelado': return 'bg-slate-100 text-slate-700 border-slate-300 line-through'
    default: return 'bg-gray-100 text-gray-700 border-gray-300'
  }
}

/**
 * Transiciones válidas para guiar el flujo. El usuario también puede saltar a
 * cualquier otro estado, pero éstas son las sugeridas.
 */
export const TRANSICIONES_SUGERIDAS: Record<ProyectoEstado, ProyectoEstado[]> = {
  'Idea': ['Planificado', 'Cancelado'],
  'Planificado': ['En revisión', 'Aprobado', 'Cancelado'],
  'En revisión': ['Aprobado', 'Planificado', 'Cancelado'],
  'Aprobado': ['En progreso', 'Cancelado'],
  'En progreso': ['Bloqueado', 'En pausa', 'Completado', 'Cancelado'],
  'Bloqueado': ['En progreso', 'Cancelado'],
  'En pausa': ['En progreso', 'Cancelado'],
  'Completado': [],
  'Cancelado': [],
}

export type RiesgoNivel = 'Alto' | 'Medio' | 'Bajo' | 'Sin fecha'

export type RiesgoProyecto = {
  nivel: RiesgoNivel
  motivo: string
  color: string
}

export type ProyectoRiesgoNivel = 'Alto' | 'Medio' | 'Bajo'

export type ProyectoRiesgoAdjunto = {
  _id: string
  nombre_original: string
  archivo: string
  mime_type?: string
  size_bytes?: number
  subido_por?: string
  subido_en?: string
}

export type ProyectoRiesgoRegistro = {
  _id: string
  texto: string
  nivel: ProyectoRiesgoNivel
  autor?: string
  autor_id?: string | null
  adjuntos?: ProyectoRiesgoAdjunto[]
  createdAt?: string
  updatedAt?: string
}
