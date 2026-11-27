export const FASES_VALIDAS = [1, 2, 3] as const

/** Normaliza una lista de fases (únicas, válidas y ordenadas). Acepta número, lista o texto "1,2". */
export function normalizeFases(raw: unknown): number[] {
  if (raw == null || raw === '') return []
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [raw]
  const out = new Set<number>()
  for (const it of items) {
    const n = typeof it === 'number' ? it : Number(String(it).trim())
    if ((FASES_VALIDAS as readonly number[]).includes(n)) out.add(n)
  }
  return [...out].sort((a, b) => a - b)
}

/** Fase principal (la menor) para compatibilidad con vistas que usan un solo valor. */
export function fasePrincipal(fases: number[]): number | null {
  return fases.length ? fases[0]! : null
}

/** Departamento de TI: código `IT` o id EHR 8. */
export function esDepartamentoIT(
  dept: { codigo?: unknown; ehr_departamento_id?: unknown } | null | undefined,
): boolean {
  if (!dept) return false
  return String(dept.codigo ?? '').trim().toUpperCase() === 'IT' || Number(dept.ehr_departamento_id) === 8
}
