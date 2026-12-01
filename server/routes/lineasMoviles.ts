import { Router, type NextFunction, type Request, type Response } from 'express'
import mongoose from 'mongoose'
import multer from 'multer'

import { Empleado } from '../db/models/Empleado.js'
import { Empresa } from '../db/models/Empresa.js'
import { LineaMovil } from '../db/models/LineaMovil.js'
import { requirePermiso } from '../middleware/requireAuth.js'
import {
  nombreDepartamento,
  recomendarLinea,
  unidadDeNegocio,
} from '../utils/lineaAnalisis.js'
import {
  claveTelefono,
  filasDesdeExcel,
  formatearNumero,
  parseFechaLinea,
  situacionVencimiento,
  soloDigitos,
} from '../utils/lineaMovil.js'

const POP_EMPLEADO = {
  path: 'empleado_id',
  select: 'nombre codigo activo puesto departamento telefono datos_externos departamento_id',
  populate: {
    path: 'departamento_id',
    select: 'nombre ehr_empresa_id empresa_id',
    populate: { path: 'empresa_id', select: 'nombre ehr_empresa_id' },
  },
} as const

export const lineasMovilesRouter = Router()

const canView = requirePermiso('lineas:ver')
const canEdit = requirePermiso('lineas:editar')

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
}).single('archivo')

type EmpLean = {
  _id: mongoose.Types.ObjectId
  nombre: string
  codigo: string
  telefono?: string
  activo?: boolean
  puesto?: string
  departamento?: string
}

function indiceEmpleados(emps: EmpLean[]): Map<string, EmpLean> {
  const map = new Map<string, EmpLean>()
  for (const e of emps) {
    const clave = claveTelefono(e.telefono)
    if (!clave) continue
    const prev = map.get(clave)
    if (!prev || (e.activo && !prev.activo)) map.set(clave, e)
  }
  return map
}

async function cargarEmpleados(): Promise<EmpLean[]> {
  return Empleado.find()
    .select('nombre codigo telefono activo puesto departamento datos_externos departamento_id')
    .populate({ path: 'departamento_id', select: 'nombre ehr_empresa_id empresa_id', populate: { path: 'empresa_id', select: 'nombre ehr_empresa_id' } })
    .lean() as Promise<EmpLean[]>
}

async function empresasPorEhr(): Promise<Map<number, string>> {
  const rows = await Empresa.find({ ehr_empresa_id: { $ne: null } }).select('nombre ehr_empresa_id').lean()
  return new Map(
    rows
      .filter((e) => e.ehr_empresa_id != null)
      .map((e) => [e.ehr_empresa_id as number, e.nombre]),
  )
}

function asignacionDesdeMaestro(
  clave: string,
  indice: Map<string, EmpLean>,
): { empleado_id: mongoose.Types.ObjectId | null; origen_asignacion: 'maestro' | null } {
  const emp = indice.get(clave)
  if (!emp) return { empleado_id: null, origen_asignacion: null }
  return { empleado_id: emp._id, origen_asignacion: 'maestro' }
}

lineasMovilesRouter.get('/resumen', canView, async (_req, res, next) => {
  try {
    const [lineas, emps, empresas] = await Promise.all([
      LineaMovil.find().populate(POP_EMPLEADO).lean(),
      cargarEmpleados(),
      empresasPorEhr(),
    ])
    res.json(armarResumen(lineas, emps, empresas))
  } catch (err) {
    next(err)
  }
})

lineasMovilesRouter.get('/', canView, async (req, res, next) => {
  try {
    const [lineas, empresas] = await Promise.all([
      LineaMovil.find().populate(POP_EMPLEADO).sort({ numero: 1 }).lean(),
      empresasPorEhr(),
    ])
    const recomendacionFiltro = String(req.query.recomendacion ?? '')
    const q = String(req.query.q ?? '').trim().toLowerCase()
    const asignacion = String(req.query.asignacion ?? '')
    const vencimiento = String(req.query.vencimiento ?? '')
    const plan = String(req.query.plan ?? '')
    const hoy = new Date()
    const data = lineas.filter((l) => {
      const emp = l.empleado_id as { nombre?: string; codigo?: string; activo?: boolean } | null
      if (plan && l.nombre_plan !== plan) return false
      if (vencimiento && situacionVencimiento(l.fecha_vencimiento as Date | null, hoy) !== vencimiento) return false
      if (asignacion === 'asignada' && !(emp && emp.activo !== false)) return false
      if (asignacion === 'sin_asignar' && emp) return false
      if (asignacion === 'inactivo' && !(emp && emp.activo === false)) return false
      const rec = recomendarLinea({
        tieneEmpleado: Boolean(emp),
        activo: emp ? emp.activo !== false : null,
        situacion: situacionVencimiento(l.fecha_vencimiento as Date | null, hoy),
        estadoContrato: String(l.estado_contrato ?? ''),
      })
      if (recomendacionFiltro && rec.codigo !== recomendacionFiltro) return false
      if (q) {
        const blob = [l.numero, l.modelo_terminal, l.nombre_plan, l.nombre_cliente, emp?.nombre, emp?.codigo]
          .join(' ')
          .toLowerCase()
        const digitos = soloDigitos(q)
        if (!blob.includes(q) && !(digitos.length >= 4 && blob.includes(digitos))) return false
      }
      return true
    })
    res.json(data.map((l) => enriquecerLinea(l, empresas, hoy)))
  } catch (err) {
    next(err)
  }
})

lineasMovilesRouter.post('/', canEdit, async (req, res, next) => {
  try {
    const numero = soloDigitos(req.body?.numero)
    if (numero.length < 8) {
      res.status(400).json({ error: 'Indica un número de teléfono válido.' })
      return
    }
    const doc = await LineaMovil.create({
      ...camposLinea(req.body as Record<string, unknown>),
      numero,
      clave: claveTelefono(numero),
      origen_asignacion: req.body?.empleado_id ? 'manual' : null,
    })
    const full = await LineaMovil.findById(doc._id)
      .populate('empleado_id', 'nombre codigo activo puesto departamento telefono')
      .lean()
    res.status(201).json(full)
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      res.status(409).json({ error: 'Ese número ya está en el inventario.' })
      return
    }
    next(err)
  }
})

lineasMovilesRouter.put('/:id', canEdit, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'ID inválido' })
      return
    }
    const patch = camposLinea(req.body as Record<string, unknown>)
    if (req.body?.numero != null) {
      const numero = soloDigitos(req.body.numero)
      if (numero.length < 8) {
        res.status(400).json({ error: 'Indica un número de teléfono válido.' })
        return
      }
      patch.numero = numero
      patch.clave = claveTelefono(numero)
    }
    if (req.body?.empleado_id !== undefined) {
      patch.origen_asignacion = patch.empleado_id ? 'manual' : null
    }
    const doc = await LineaMovil.findByIdAndUpdate(req.params.id, patch, { new: true, runValidators: true })
      .populate('empleado_id', 'nombre codigo activo puesto departamento telefono')
    if (!doc) {
      res.status(404).json({ error: 'Línea no encontrada' })
      return
    }
    res.json(doc)
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      res.status(409).json({ error: 'Ese número ya está en el inventario.' })
      return
    }
    next(err)
  }
})

lineasMovilesRouter.delete('/:id', canEdit, async (req, res, next) => {
  try {
    const doc = await LineaMovil.findByIdAndDelete(req.params.id)
    if (!doc) {
      res.status(404).json({ error: 'Línea no encontrada' })
      return
    }
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

/** Vuelve a cruzar las líneas (salvo las asignadas a mano) con el teléfono del maestro. */
lineasMovilesRouter.post('/recruzar', canEdit, async (_req, res, next) => {
  try {
    const indice = indiceEmpleados(await cargarEmpleados())
    const lineas = await LineaMovil.find({ origen_asignacion: { $ne: 'manual' } })
    let asignadas = 0
    let liberadas = 0
    for (const l of lineas) {
      const match = asignacionDesdeMaestro(l.clave || claveTelefono(l.numero), indice)
      const antes = l.empleado_id ? String(l.empleado_id) : ''
      const ahora = match.empleado_id ? String(match.empleado_id) : ''
      if (antes === ahora && l.origen_asignacion === match.origen_asignacion) continue
      l.empleado_id = match.empleado_id
      l.origen_asignacion = match.origen_asignacion
      await l.save()
      if (ahora) asignadas++
      else liberadas++
    }
    res.json({ ok: true, revisadas: lineas.length, asignadas, liberadas })
  } catch (err) {
    next(err)
  }
})

lineasMovilesRouter.post('/importar', canEdit, (req, res, next) => {
  upload(req, res, (err) => {
    if (err) {
      next(err)
      return
    }
    void importar(req, res, next)
  })
})

async function importar(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file?.buffer) {
      res.status(400).json({ error: 'Adjunta el Excel del operador (.xlsx).' })
      return
    }
    const { filas, errores } = filasDesdeExcel(req.file.buffer)
    if (!filas.length) {
      res.status(400).json({ error: errores[0] ?? 'Archivo sin líneas.', errores })
      return
    }
    const indice = indiceEmpleados(await cargarEmpleados())
    let creadas = 0
    let actualizadas = 0
    let cruzadas = 0
    let sin_empleado = 0
    for (const fila of filas) {
      const prev = await LineaMovil.findOne({ numero: fila.numero })
      const match = asignacionDesdeMaestro(fila.clave, indice)
      const conservarManual = prev?.origen_asignacion === 'manual' && prev.empleado_id
      const empleado_id = conservarManual ? prev.empleado_id : match.empleado_id
      const origen_asignacion = conservarManual ? 'manual' : match.origen_asignacion
      if (origen_asignacion === 'maestro') cruzadas++
      else if (!empleado_id) sin_empleado++
      const set = {
        clave: fila.clave,
        modelo_terminal: fila.modelo_terminal,
        estado_contrato: fila.estado_contrato,
        fecha_activacion: fila.fecha_activacion,
        fecha_renovacion: fila.fecha_renovacion,
        fecha_vencimiento: fila.fecha_vencimiento,
        nombre_plan: fila.nombre_plan,
        codigo_cliente: fila.codigo_cliente,
        nombre_cliente: fila.nombre_cliente,
        empleado_id,
        origen_asignacion,
      }
      if (prev) {
        await LineaMovil.updateOne({ _id: prev._id }, set)
        actualizadas++
      } else {
        await LineaMovil.create({ numero: fila.numero, ...set })
        creadas++
      }
    }
    res.json({
      ok: true,
      leidas: filas.length,
      creadas,
      actualizadas,
      cruzadas,
      sin_empleado,
      errores: errores.slice(0, 20),
    })
  } catch (err) {
    next(err)
  }
}

function camposLinea(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of ['modelo_terminal', 'estado_contrato', 'nombre_plan', 'codigo_cliente', 'nombre_cliente', 'notas', 'observacion'] as const) {
    if (body[k] !== undefined) out[k] = String(body[k] ?? '').trim()
  }
  for (const k of ['fecha_activacion', 'fecha_renovacion', 'fecha_vencimiento'] as const) {
    if (body[k] !== undefined) out[k] = body[k] ? parseFechaLinea(body[k]) : null
  }
  if (body.empleado_id !== undefined) {
    const id = String(body.empleado_id ?? '').trim()
    out.empleado_id = mongoose.isValidObjectId(id) ? id : null
  }
  return out
}

type EmpContexto = {
  nombre?: string
  codigo?: string
  activo?: boolean
  puesto?: string
  departamento?: string
  telefono?: string
  datos_externos?: Record<string, unknown> | null
  departamento_id?: {
    nombre?: string
    ehr_empresa_id?: number | null
    empresa_id?: { nombre?: string } | string | null
  } | string | null
}

type LineaLean = {
  _id?: unknown
  numero: string
  nombre_plan?: string
  modelo_terminal?: string
  estado_contrato?: string
  fecha_vencimiento?: Date | null
  clave?: string
  observacion?: string
  empleado_id?: EmpContexto | null
}

function enriquecerLinea(
  l: LineaLean,
  empresas: Map<number, string>,
  hoy: Date,
) {
  const emp = l.empleado_id ?? null
  const situacion = situacionVencimiento(l.fecha_vencimiento, hoy)
  const recomendacion = recomendarLinea({
    tieneEmpleado: Boolean(emp),
    activo: emp ? emp.activo !== false : null,
    situacion,
    estadoContrato: String(l.estado_contrato ?? ''),
  })
  return {
    ...l,
    numero_formato: formatearNumero(String(l.numero)),
    situacion,
    departamento: nombreDepartamento(emp),
    unidad_negocio: unidadDeNegocio(emp, empresas),
    recomendacion,
  }
}

function armarResumen(lineas: LineaLean[], emps: EmpLean[], empresas: Map<number, string>) {
  const hoy = new Date()
  const clavesLinea = new Set(lineas.map((l) => l.clave || claveTelefono(l.numero)))
  let asignadas = 0
  let sinAsignar = 0
  let asignadasInactivo = 0
  let vencidas = 0
  let porVencer = 0
  let vigentes = 0
  let contratoActivo = 0
  const porPlan = new Map<string, number>()
  const porMes = new Map<string, number>()

  const vencidasDetalle: { numero: string; plan: string; empleado: string; fecha: string }[] = []
  const inactivosDetalle: { numero: string; empleado: string; departamento: string }[] = []

  for (const l of lineas) {
    const emp = l.empleado_id
    if (!emp) sinAsignar++
    else if (emp.activo === false) {
      asignadasInactivo++
      inactivosDetalle.push({
        numero: formatearNumero(l.numero),
        empleado: emp.nombre ?? '',
        departamento: emp.departamento ?? '',
      })
    } else asignadas++

    const sit = situacionVencimiento(l.fecha_vencimiento, hoy)
    if (sit === 'vencida') {
      vencidas++
      vencidasDetalle.push({
        numero: formatearNumero(l.numero),
        plan: l.nombre_plan ?? '',
        empleado: emp?.nombre ?? 'Sin asignar',
        fecha: l.fecha_vencimiento ? new Date(l.fecha_vencimiento).toISOString() : '',
      })
    } else if (sit === 'por_vencer') porVencer++
    else if (sit === 'vigente') vigentes++

    if ((l.estado_contrato ?? '').toUpperCase() === 'ACTIVO') contratoActivo++
    const plan = l.nombre_plan || 'Sin plan'
    porPlan.set(plan, (porPlan.get(plan) ?? 0) + 1)
    if (l.fecha_vencimiento && sit !== 'vencida') {
      const f = new Date(l.fecha_vencimiento)
      const key = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`
      porMes.set(key, (porMes.get(key) ?? 0) + 1)
    }
  }

  const maestroSinLinea = emps
    .filter((e) => e.activo && claveTelefono(e.telefono) && !clavesLinea.has(claveTelefono(e.telefono)))
    .map((e) => ({
      _id: String(e._id),
      nombre: e.nombre,
      codigo: e.codigo,
      telefono: e.telefono ?? '',
      departamento: e.departamento ?? '',
    }))

  const decisiones: { tipo: string; titulo: string; detalle: string; cantidad: number }[] = []
  if (vencidas) {
    decisiones.push({
      tipo: 'vencida',
      titulo: 'Contratos vencidos',
      detalle: 'Estas líneas ya pasaron su fecha de vencimiento. Renovar o dar de baja.',
      cantidad: vencidas,
    })
  }
  if (porVencer) {
    decisiones.push({
      tipo: 'por_vencer',
      titulo: 'Vencen en los próximos 90 días',
      detalle: 'Hay tiempo para negociar renovación o cambio de plan antes del corte.',
      cantidad: porVencer,
    })
  }
  if (sinAsignar) {
    decisiones.push({
      tipo: 'sin_asignar',
      titulo: 'Líneas sin empleado',
      detalle: 'No coinciden con ningún teléfono del maestro. Asignarlas a mano o actualizar el teléfono del empleado.',
      cantidad: sinAsignar,
    })
  }
  if (asignadasInactivo) {
    decisiones.push({
      tipo: 'inactivo',
      titulo: 'Asignadas a empleados inactivos',
      detalle: 'El colaborador ya no está activo. Recuperar la línea o reasignarla.',
      cantidad: asignadasInactivo,
    })
  }
  if (maestroSinLinea.length) {
    decisiones.push({
      tipo: 'maestro_sin_linea',
      titulo: 'Empleados activos con teléfono fuera del inventario',
      detalle: 'El maestro tiene un teléfono que no aparece en el reporte del operador.',
      cantidad: maestroSinLinea.length,
    })
  }

  return {
    total: lineas.length,
    asignadas,
    sin_asignar: sinAsignar,
    asignadas_inactivo: asignadasInactivo,
    vencidas,
    por_vencer: porVencer,
    vigentes,
    contrato_activo: contratoActivo,
    por_plan: [...porPlan.entries()].map(([plan, count]) => ({ plan, count })).sort((a, b) => b.count - a.count),
    vencen_por_mes: [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, count]) => ({ mes, count })),
    decisiones,
    vencidas_detalle: vencidasDetalle.slice(0, 25),
    inactivos_detalle: inactivosDetalle.slice(0, 25),
    maestro_sin_linea: maestroSinLinea.slice(0, 40),
    ...cortesAnalisis(lineas, empresas, hoy),
  }
}

function cortesAnalisis(lineas: LineaLean[], empresas: Map<number, string>, hoy: Date) {
  type Grupo = {
    nombre: string
    total: number
    asignadas: number
    sin_asignar: number
    cancelar: number
    no_cancelar: number
    reasignar: number
  }
  const deptos = new Map<string, Grupo>()
  const unidades = new Map<string, Grupo>()
  const sinAsignar: Array<Record<string, unknown>> = []
  const conteo = { cancelar: 0, no_cancelar: 0, reasignar: 0, revisar: 0 }

  const tomar = (map: Map<string, Grupo>, nombre: string, rec: string, asignada: boolean) => {
    const g = map.get(nombre) ?? {
      nombre, total: 0, asignadas: 0, sin_asignar: 0, cancelar: 0, no_cancelar: 0, reasignar: 0,
    }
    g.total++
    if (asignada) g.asignadas++
    else g.sin_asignar++
    if (rec === 'cancelar') g.cancelar++
    if (rec === 'no_cancelar') g.no_cancelar++
    if (rec === 'reasignar') g.reasignar++
    map.set(nombre, g)
  }

  for (const l of lineas) {
    const row = enriquecerLinea(l, empresas, hoy)
    const rec = row.recomendacion.codigo
    conteo[rec]++
    const asignada = Boolean(l.empleado_id)
    tomar(deptos, row.departamento, rec, asignada)
    tomar(unidades, row.unidad_negocio, rec, asignada)
    if (!l.empleado_id) {
      sinAsignar.push({
        _id: l._id,
        numero: row.numero_formato,
        plan: l.nombre_plan ?? '',
        modelo: l.modelo_terminal ?? '',
        situacion: row.situacion,
        vencimiento: l.fecha_vencimiento ?? null,
        recomendacion: row.recomendacion,
        observacion: l.observacion ?? '',
      })
    }
  }

  const orden = (a: Grupo, b: Grupo) => b.cancelar - a.cancelar || b.total - a.total
  return {
    recomendacion: conteo,
    sin_asignar_detalle: sinAsignar,
    por_departamento: [...deptos.values()].sort(orden),
    por_unidad_negocio: [...unidades.values()].sort(orden),
  }
}
