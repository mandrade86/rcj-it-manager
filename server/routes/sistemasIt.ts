import { Router, type NextFunction, type Request, type Response } from 'express'
import mongoose from 'mongoose'

import { Departamento } from '../db/models/Departamento.js'
import { Proyecto } from '../db/models/Proyecto.js'
import { SISTEMA_ESTADOS, SistemaIT } from '../db/models/SistemaIT.js'
import { esDepartamentoIT } from '../utils/proyectoFases.js'
import { resolveDepartamentosUsuario } from '../utils/proyectoScope.js'

/**
 * CRUD de sistemas de IT para usarlos en proyectos.
 * Lectura: cualquier usuario autenticado. Escritura: administradores,
 * `it:arquitectura:editar` o personas del departamento de IT.
 */
export const sistemasItRouter = Router()

async function puedeEditarSistemas(req: Request): Promise<boolean> {
  const u = req.user
  if (!u) return false
  const permisos = u.permisos ?? []
  if (permisos.includes('*') || permisos.includes('it:arquitectura:editar')) return true
  if (esDepartamentoIT({ codigo: u.departamento_codigo })) return true
  const deptIds = await resolveDepartamentosUsuario(u._id)
  if (!deptIds.length) return false
  const depts = await Departamento.find({ _id: { $in: deptIds } })
    .select('codigo ehr_departamento_id')
    .lean()
  return depts.some((d) => esDepartamentoIT(d as { codigo?: unknown; ehr_departamento_id?: unknown }))
}

async function requireEditarSistemas(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!(await puedeEditarSistemas(req))) {
      res.status(403).json({ error: 'Solo el área de IT puede administrar sistemas.' })
      return
    }
    next()
  } catch (err) {
    next(err)
  }
}

function pickSistema(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of ['nombre', 'descripcion', 'stack', 'integraciones', 'responsable', 'notas'] as const) {
    if (body[k] !== undefined) out[k] = String(body[k] ?? '').trim()
  }
  if (body.estado !== undefined && (SISTEMA_ESTADOS as readonly string[]).includes(String(body.estado))) {
    out.estado = body.estado
  }
  if (Array.isArray(body.tags)) {
    out.tags = body.tags.map((t) => String(t).trim()).filter(Boolean)
  }
  if (body.orden !== undefined) {
    const n = Number(body.orden)
    out.orden = Number.isFinite(n) ? n : 0
  }
  return out
}

sistemasItRouter.get('/', async (req, res, next) => {
  try {
    const puede_editar = await puedeEditarSistemas(req)
    const items = await SistemaIT.find({ activo: true }).sort({ orden: 1, nombre: 1 }).lean()
    res.json({ data: items, puede_editar })
  } catch (err) {
    next(err)
  }
})

sistemasItRouter.post('/', requireEditarSistemas, async (req, res, next) => {
  try {
    const data = pickSistema(req.body as Record<string, unknown>)
    if (!data.nombre) {
      res.status(400).json({ error: 'El nombre del sistema es obligatorio.' })
      return
    }
    if (!data.stack) data.stack = 'Por definir'
    const item = await SistemaIT.create(data)
    res.status(201).json({ data: item })
  } catch (err) {
    next(err)
  }
})

sistemasItRouter.put('/:id', requireEditarSistemas, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'ID inválido' })
      return
    }
    const data = pickSistema(req.body as Record<string, unknown>)
    if (data.nombre === '') {
      res.status(400).json({ error: 'El nombre del sistema es obligatorio.' })
      return
    }
    if (data.stack === '') data.stack = 'Por definir'
    const item = await SistemaIT.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    })
    if (!item) {
      res.status(404).json({ error: 'Sistema no encontrado' })
      return
    }
    res.json({ data: item })
  } catch (err) {
    next(err)
  }
})

/** Desactiva el sistema y lo quita de los proyectos que lo usan. */
sistemasItRouter.delete('/:id', requireEditarSistemas, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'ID inválido' })
      return
    }
    const item = await SistemaIT.findByIdAndUpdate(req.params.id, { activo: false })
    if (!item) {
      res.status(404).json({ error: 'Sistema no encontrado' })
      return
    }
    await Proyecto.updateMany({ sistema_ids: item._id }, { $pull: { sistema_ids: item._id } })
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})
