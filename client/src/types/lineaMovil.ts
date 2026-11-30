export type LineaEmpleado = {
  _id: string
  nombre: string
  codigo: string
  activo?: boolean
  puesto?: string
  departamento?: string
  telefono?: string
}

export type SituacionLinea = 'vigente' | 'por_vencer' | 'vencida' | 'sin_fecha'

export type LineaMovil = {
  _id: string
  numero: string
  numero_formato?: string
  clave?: string
  modelo_terminal: string
  estado_contrato: string
  fecha_activacion?: string | null
  fecha_renovacion?: string | null
  fecha_vencimiento?: string | null
  nombre_plan: string
  codigo_cliente: string
  nombre_cliente: string
  empleado_id?: string | LineaEmpleado | null
  origen_asignacion?: 'maestro' | 'manual' | null
  notas?: string
  situacion?: SituacionLinea
}

export type LineasResumen = {
  total: number
  asignadas: number
  sin_asignar: number
  asignadas_inactivo: number
  vencidas: number
  por_vencer: number
  vigentes: number
  contrato_activo: number
  por_plan: { plan: string; count: number }[]
  vencen_por_mes: { mes: string; count: number }[]
  decisiones: { tipo: string; titulo: string; detalle: string; cantidad: number }[]
  vencidas_detalle: { numero: string; plan: string; empleado: string; fecha: string }[]
  inactivos_detalle: { numero: string; empleado: string; departamento: string }[]
  maestro_sin_linea: { _id: string; nombre: string; codigo: string; telefono: string; departamento: string }[]
}

export function lineaEmpleado(l: LineaMovil): LineaEmpleado | null {
  const e = l.empleado_id
  if (!e || typeof e === 'string') return null
  return e
}
