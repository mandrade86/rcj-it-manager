import type { SituacionLinea } from './lineaMovil.js'

export type RecomendacionCodigo = 'cancelar' | 'no_cancelar' | 'reasignar' | 'revisar'

export type RecomendacionLinea = {
  codigo: RecomendacionCodigo
  titulo: string
  motivo: string
}

type TextoObj = { descripcion?: unknown; nombre?: unknown; name?: unknown }

function textoDe(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (value && typeof value === 'object') {
    const o = value as TextoObj
    const n = o.descripcion ?? o.nombre ?? o.name
    if (typeof n === 'string') return n.trim()
  }
  return ''
}

/** Primer texto no vacío entre claves del payload EHR (`datos_externos`). */
export function textoEhr(ext: Record<string, unknown> | null | undefined, claves: string[]): string {
  if (!ext) return ''
  for (const clave of claves) {
    const t = textoDe(ext[clave])
    if (t) return t
  }
  return ''
}

export function empresaIdEhr(ext: Record<string, unknown> | null | undefined): number | null {
  if (!ext) return null
  const n = Number(ext.empresaId ?? ext.empresa_id ?? ext.idEmpresa)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Unidad de negocio del EHR: nombre que venga en el empleado, si no el
 * `empresaId` contra el catálogo de empresas, si no la empresa del departamento.
 */
export function unidadDeNegocio(
  emp: {
    datos_externos?: Record<string, unknown> | null
    departamento_id?: {
      ehr_empresa_id?: number | null
      empresa_id?: { nombre?: string; ehr_empresa_id?: number | null } | string | null
    } | string | null
  } | null,
  empresasPorEhr: Map<number, string>,
): string {
  if (!emp) return 'Sin unidad de negocio'
  const directa = textoEhr(emp.datos_externos, [
    'unidadNegocio', 'unidad_negocio', 'unidadDeNegocio', 'unidad',
    'businessUnit', 'nombreEmpresa', 'empresaNombre',
  ])
  if (directa) return directa
  const id = empresaIdEhr(emp.datos_externos)
  if (id != null && empresasPorEhr.get(id)) return empresasPorEhr.get(id)!
  const dept = emp.departamento_id
  if (dept && typeof dept === 'object') {
    const empresa = dept.empresa_id
    if (empresa && typeof empresa === 'object' && empresa.nombre) return empresa.nombre
    if (dept.ehr_empresa_id != null && empresasPorEhr.get(dept.ehr_empresa_id)) {
      return empresasPorEhr.get(dept.ehr_empresa_id)!
    }
  }
  return 'Sin unidad de negocio'
}

export function nombreDepartamento(
  emp: {
    departamento?: string | null
    datos_externos?: Record<string, unknown> | null
    departamento_id?: { nombre?: string } | string | null
  } | null,
): string {
  if (!emp) return 'Sin departamento'
  const dept = emp.departamento_id
  if (dept && typeof dept === 'object' && dept.nombre) return dept.nombre
  if (emp.departamento?.trim()) return emp.departamento.trim()
  const desdeEhr = textoEhr(emp.datos_externos, ['departamento'])
  return desdeEhr || 'Sin departamento'
}

/**
 * Cancelar: nadie activo la usa y el contrato ya venció o vence pronto.
 * No cancelar: la usa un activo, o sigue vigente y conviene reasignarla.
 * Reasignar: sigue a nombre de alguien que ya no está activo.
 */
export function recomendarLinea(input: {
  tieneEmpleado: boolean
  activo: boolean | null
  situacion: SituacionLinea
  estadoContrato: string
}): RecomendacionLinea {
  const contrato = input.estadoContrato.trim().toUpperCase()
  if (input.tieneEmpleado && input.activo !== false) {
    return {
      codigo: 'no_cancelar',
      titulo: 'No cancelar',
      motivo: 'La usa un colaborador activo del EHR.',
    }
  }
  if (input.tieneEmpleado && input.activo === false) {
    return {
      codigo: 'reasignar',
      titulo: 'Reasignar o cancelar',
      motivo: 'El colaborador ya no está activo. Si nadie más la necesita, se puede cancelar.',
    }
  }
  if (contrato && contrato !== 'ACTIVO') {
    return {
      codigo: 'cancelar',
      titulo: 'Cancelar',
      motivo: `Sin asignar y el contrato del operador está en ${contrato}.`,
    }
  }
  if (input.situacion === 'vencida') {
    return {
      codigo: 'cancelar',
      titulo: 'Cancelar',
      motivo: 'Nadie la tiene asignada y la fecha de vencimiento ya pasó.',
    }
  }
  if (input.situacion === 'por_vencer') {
    return {
      codigo: 'cancelar',
      titulo: 'Cancelar',
      motivo: 'Sin asignar y vence en los próximos 90 días. Conviene darla de baja antes de renovar.',
    }
  }
  if (input.situacion === 'vigente') {
    return {
      codigo: 'no_cancelar',
      titulo: 'No cancelar',
      motivo: 'El contrato sigue vigente. Reasignarla sale mejor que cancelarla con el plazo corrido.',
    }
  }
  return {
    codigo: 'revisar',
    titulo: 'Revisar',
    motivo: 'Sin asignar y sin fecha de vencimiento. Confirma con el operador antes de cancelar.',
  }
}
