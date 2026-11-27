import type { SistemaIT } from '@/types/itArquitectura'

async function parseError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string; message?: string }
    return j.error ?? j.message ?? res.statusText
  } catch {
    return res.statusText
  }
}

export type SistemasItResponse = { data: SistemaIT[]; puede_editar: boolean }

/** Catálogo de sistemas de IT (con indicador de si el usuario puede administrarlos). */
export async function fetchSistemasIt(): Promise<SistemasItResponse> {
  const res = await fetch('/api/sistemas-it')
  if (!res.ok) throw new Error(await parseError(res))
  return (await res.json()) as SistemasItResponse
}

export async function createSistemaIt(body: Partial<SistemaIT>): Promise<SistemaIT> {
  const res = await fetch('/api/sistemas-it', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return ((await res.json()) as { data: SistemaIT }).data
}

export async function updateSistemaIt(id: string, body: Partial<SistemaIT>): Promise<SistemaIT> {
  const res = await fetch(`/api/sistemas-it/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return ((await res.json()) as { data: SistemaIT }).data
}

export async function deleteSistemaIt(id: string): Promise<void> {
  const res = await fetch(`/api/sistemas-it/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(await parseError(res))
}
