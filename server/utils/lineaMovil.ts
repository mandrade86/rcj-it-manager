import xlsx from 'xlsx'

/** Solo dígitos. */
export function soloDigitos(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '')
}

/**
 * Clave de cruce con el maestro: los últimos 8 dígitos (número local de Honduras).
 * Así coinciden `50494416168` del operador y `9441-6168` del empleado.
 */
export function claveTelefono(raw: unknown): string {
  const d = soloDigitos(raw)
  if (d.length >= 8) return d.slice(-8)
  return d
}

export function formatearNumero(digitos: string): string {
  const d = soloDigitos(digitos)
  if (d.length === 11 && d.startsWith('504')) {
    return `504 ${d.slice(3, 7)}-${d.slice(7)}`
  }
  if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`
  return d
}

/** Fecha de celda Excel: serial, Date o texto M/D/YY. */
export function parseFechaLinea(raw: unknown): Date | null {
  if (raw == null || raw === '') return null
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate(), 12)
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = xlsx.SSF.parse_date_code(raw)
    if (parsed) return new Date(parsed.y, parsed.m - 1, parsed.d, 12)
  }
  const s = String(raw).trim()
  const mdy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (mdy) {
    const year = Number(mdy[3]!.length === 2 ? `20${mdy[3]}` : mdy[3])
    return new Date(year, Number(mdy[1]) - 1, Number(mdy[2]), 12)
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12)
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

export type FilaLineaExcel = {
  numero: string
  clave: string
  modelo_terminal: string
  estado_contrato: string
  fecha_activacion: Date | null
  fecha_renovacion: Date | null
  fecha_vencimiento: Date | null
  nombre_plan: string
  codigo_cliente: string
  nombre_cliente: string
}

function normHeader(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function pick(row: Record<string, unknown>, aliases: string[]): unknown {
  const wanted = aliases.map(normHeader)
  for (const [k, v] of Object.entries(row)) {
    if (wanted.includes(normHeader(k))) return v
  }
  return undefined
}

/** Lee la hoja DETALLE (o la primera) del reporte del operador. */
export function filasDesdeExcel(buffer: Buffer): { filas: FilaLineaExcel[]; errores: string[] } {
  const wb = xlsx.read(buffer, { type: 'buffer', cellDates: true })
  const name = wb.SheetNames.find((n) => normHeader(n) === 'detalle') ?? wb.SheetNames[0]
  if (!name) return { filas: [], errores: ['El archivo no tiene hojas.'] }
  const rows = xlsx.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name]!, { defval: '' })
  const filas: FilaLineaExcel[] = []
  const errores: string[] = []
  const vistos = new Set<string>()
  rows.forEach((row, i) => {
    const numero = soloDigitos(pick(row, ['numero telefono', 'numero', 'telefono', 'msisdn', 'linea']))
    if (!numero) return
    if (vistos.has(numero)) {
      errores.push(`Fila ${i + 2}: número duplicado ${numero}`)
      return
    }
    vistos.add(numero)
    filas.push({
      numero,
      clave: claveTelefono(numero),
      modelo_terminal: String(pick(row, ['modelo terminal', 'modelo', 'equipo']) ?? '').trim(),
      estado_contrato: String(pick(row, ['estado contrato', 'estado']) ?? '').trim().toUpperCase(),
      fecha_activacion: parseFechaLinea(pick(row, ['fecha activacion', 'activacion'])),
      fecha_renovacion: parseFechaLinea(pick(row, ['fecha renovacion', 'renovacion'])),
      fecha_vencimiento: parseFechaLinea(pick(row, ['fecha vencimiento', 'vencimiento'])),
      nombre_plan: String(pick(row, ['nombre plan', 'plan']) ?? '').trim(),
      codigo_cliente: String(pick(row, ['codigo cliente largo', 'codigo cliente', 'codigo']) ?? '').trim(),
      nombre_cliente: String(pick(row, ['nombre cliente', 'cliente', 'empresa']) ?? '').trim(),
    })
  })
  if (!filas.length) errores.push('No se encontraron números de teléfono en el archivo.')
  return { filas, errores }
}

export type SituacionLinea = 'vigente' | 'por_vencer' | 'vencida' | 'sin_fecha'

const MS_DIA = 86_400_000

/** Situación del contrato respecto a hoy. Por vencer = dentro de `diasAviso` días. */
export function situacionVencimiento(
  fecha: Date | string | null | undefined,
  hoy = new Date(),
  diasAviso = 90,
): SituacionLinea {
  if (!fecha) return 'sin_fecha'
  const f = fecha instanceof Date ? fecha : new Date(fecha)
  if (Number.isNaN(f.getTime())) return 'sin_fecha'
  const a = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  const b = Date.UTC(f.getFullYear(), f.getMonth(), f.getDate())
  const dias = Math.round((b - a) / MS_DIA)
  if (dias < 0) return 'vencida'
  if (dias <= diasAviso) return 'por_vencer'
  return 'vigente'
}
