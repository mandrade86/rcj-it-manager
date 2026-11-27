import { useCallback, useEffect, useState } from 'react'
import { Monitor, Pencil, Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  createSistemaIt,
  deleteSistemaIt,
  fetchSistemasIt,
  updateSistemaIt,
} from '@/lib/api/sistemasIt'
import { SistemaDialog } from '@/pages/it/components/dialogs/SistemaDialog'
import type { SistemaIT } from '@/types/itArquitectura'

const ESTADO_LABEL: Record<SistemaIT['estado'], string> = {
  stable: 'Estable',
  warning: 'Advertencia',
  legacy: 'Legacy',
}

type Props = {
  value: string[]
  onChange: (ids: string[]) => void
}

/**
 * Selección de sistemas de IT para un proyecto del área de IT, con CRUD
 * (crear, editar y desactivar) para quienes administran sistemas.
 */
export function ProyectoSistemasField({ value, onChange }: Props) {
  const [sistemas, setSistemas] = useState<SistemaIT[]>([])
  const [puedeEditar, setPuedeEditar] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<SistemaIT | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await fetchSistemasIt()
      setSistemas(r.data)
      setPuedeEditar(r.puede_editar)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los sistemas')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  }

  async function handleSave(body: Partial<SistemaIT>) {
    setSaving(true)
    try {
      if (editing) {
        await updateSistemaIt(editing._id, body)
      } else {
        const created = await createSistemaIt(body)
        onChange([...value, created._id])
      }
      await load()
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'No se pudo guardar el sistema')
      throw e
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(s: SistemaIT) {
    if (!window.confirm(`¿Desactivar «${s.nombre}»? Se quitará de los proyectos que lo usan.`)) return
    try {
      await deleteSistemaIt(s._id)
      onChange(value.filter((x) => x !== s._id))
      await load()
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'No se pudo desactivar el sistema')
    }
  }

  const seleccionadosHuerfanos = value.filter((id) => !sistemas.some((s) => s._id === id))

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="flex items-center gap-1.5">
          <Monitor className="size-3.5 text-muted-foreground" />
          Sistemas de IT
        </Label>
        {puedeEditar && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => { setEditing(null); setDialogOpen(true) }}
          >
            <Plus className="size-3.5" /> Nuevo sistema
          </Button>
        )}
      </div>
      <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border border-border bg-background p-2">
        {loading ? (
          <p className="text-xs text-muted-foreground">Cargando sistemas…</p>
        ) : error ? (
          <p className="text-xs text-destructive">{error}</p>
        ) : sistemas.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Aún no hay sistemas registrados.{puedeEditar ? ' Crea el primero con «Nuevo sistema».' : ''}
          </p>
        ) : (
          sistemas.map((s) => (
            <div
              key={s._id}
              className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted/60"
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="size-3.5 accent-[var(--lime)]"
                  checked={value.includes(s._id)}
                  onChange={() => toggle(s._id)}
                />
                <span className="truncate">{s.nombre}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {s.stack} · {ESTADO_LABEL[s.estado]}
                </span>
              </label>
              {puedeEditar && (
                <>
                  <button
                    type="button"
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    title="Editar sistema"
                    onClick={() => { setEditing(s); setDialogOpen(true) }}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                    title="Desactivar sistema"
                    onClick={() => void handleDelete(s)}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </>
              )}
            </div>
          ))
        )}
      </div>
      {seleccionadosHuerfanos.length > 0 && (
        <p className="text-xs text-amber-800">
          {seleccionadosHuerfanos.length} sistema(s) seleccionado(s) ya no están activos; se quitarán al guardar.
        </p>
      )}
      <SistemaDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        onSave={handleSave}
        saving={saving}
      />
    </div>
  )
}
