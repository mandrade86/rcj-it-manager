import mongoose, { Schema } from 'mongoose'

/** Estados del flujo de un proyecto (workflow). */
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

/**
 * Cambio en el flujo del proyecto. Se guarda como historial inmutable.
 */
const ProyectoParticipanteSchema = new Schema(
  {
    usuario_id: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true },
    rol: {
      type: String,
      enum: ['editor', 'lectura'],
      default: 'lectura',
    },
    agregado_en: { type: Date, default: Date.now },
  },
  { _id: true },
)

const ProyectoCambioSchema = new Schema(
  {
    fecha: { type: Date, default: Date.now },
    de: { type: String },
    a: { type: String, required: true },
    usuario_id: { type: Schema.Types.ObjectId, ref: 'Usuario' },
    usuario_nombre: { type: String },
    comentario: { type: String },
  },
  { _id: false },
)

const AdjuntoRiesgoProyectoSchema = new Schema(
  {
    nombre_original: { type: String, required: true },
    archivo: { type: String, required: true },
    mime_type: { type: String, default: '' },
    size_bytes: { type: Number, default: 0 },
    subido_por: { type: String, default: '' },
    subido_en: { type: Date, default: Date.now },
  },
  { _id: true },
)

/** Riesgo manual registrado en el Project Status Report (bitácora con evidencias). */
const RiesgoProyectoRegistroSchema = new Schema(
  {
    texto: { type: String, required: true },
    nivel: {
      type: String,
      enum: ['Alto', 'Medio', 'Bajo'],
      default: 'Medio',
    },
    autor: { type: String, default: '' },
    autor_id: { type: Schema.Types.ObjectId, ref: 'Usuario', default: null },
    adjuntos: { type: [AdjuntoRiesgoProyectoSchema], default: [] },
  },
  { timestamps: true },
)

const ProyectoSchema = new Schema(
  {
    _id: { type: String, required: true },
    nombre: { type: String, required: true },
    descripcion: { type: String, default: '' },
    /** Eje temático libre (originalmente IT). Ahora puede ser cualquier categoría. */
    eje: { type: String, default: '' },
    /** Fase principal (la menor de `fases`). Se mantiene por compatibilidad. */
    fase: { type: Number },
    /** Un proyecto puede abarcar varias fases (1, 2 y/o 3). */
    fases: { type: [Number], default: [] },
    /** Sistemas de IT involucrados (solo proyectos del departamento de IT). */
    sistema_ids: {
      type: [{ type: Schema.Types.ObjectId, ref: 'SistemaIT' }],
      default: [],
      index: true,
    },
    /**
     * Tipo de proyecto: individual (de un usuario) o departamental (compartido).
     * Permite diferenciar el flujo y la visibilidad.
     */
    tipo: {
      type: String,
      enum: ['individual', 'departamental'],
      default: 'individual',
    },
    /** Usuario propietario / responsable directo del proyecto. */
    usuario_id: { type: Schema.Types.ObjectId, ref: 'Usuario', index: true },
    /** Departamento al que pertenece el proyecto. */
    departamento_id: { type: Schema.Types.ObjectId, ref: 'Departamento', index: true },
    /** Empresas del grupo RCJ involucradas en el proyecto (multiselección). */
    empresa_ids: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Empresa' }],
      default: [],
      index: true,
    },
    /** Nombre libre del responsable (compat, p.ej. proyectos importados). */
    responsable: { type: String },
    fecha_inicio: { type: Date },
    fecha_fin: { type: Date },
    prioridad: {
      type: String,
      enum: ['Alta', 'Media', 'Baja'],
      default: 'Media',
    },
    estado: {
      type: String,
      enum: PROYECTO_ESTADOS,
      default: 'Planificado',
    },
    /** KPI del departamento vinculado a la meta (catálogo /api/kpis). */
    kpi_id: { type: Schema.Types.ObjectId, ref: 'KPI', default: null, index: true },
    /** Meta objetivo (sincronizada con el KPI seleccionado o texto legacy). */
    meta_kpi: { type: String },
    porcentaje_avance: { type: Number, default: 0 },
    /** Presupuesto planificado del proyecto (envelope). */
    presupuesto_planificado: { type: Number, default: null },
    /** Suma de montos asignados a tareas (se recalcula automáticamente). */
    presupuesto_asignado: { type: Number, default: null },
    /** Monto ejecutado / comprometido (recalculado desde tareas). */
    presupuesto_ejecutado: { type: Number, default: null },
    moneda_presupuesto: {
      type: String,
      enum: ['HNL', 'USD'],
      default: 'HNL',
    },
    presupuesto_notas: { type: String, default: '' },
    notas: { type: String },
    /** Comentario de la jefatura para el tablero de presidencia. */
    comentario_presidencia: { type: String, default: '' },
    historial: { type: [ProyectoCambioSchema], default: [] },
    /**
     * Miembros adicionales del proyecto (p. ej. categoría General).
     * `lectura`: solo consulta; `editor`: puede editar proyecto y tareas.
     */
    participantes: { type: [ProyectoParticipanteSchema], default: [] },
    /** Riesgos documentados para reportes ejecutivos (comentarios + evidencias). */
    riesgos_registro: { type: [RiesgoProyectoRegistroSchema], default: [] },
    hitos: {
      type: [{
        nombre: { type: String, required: true },
        fecha: { type: Date, default: null },
        hecho: { type: Boolean, default: false },
      }],
      default: [],
    },
    incidencias: {
      type: [{
        titulo: { type: String, required: true },
        detalle: { type: String, default: '' },
        estado: { type: String, enum: ['Abierta', 'En curso', 'Cerrada'], default: 'Abierta' },
        fecha: { type: Date, default: null },
      }],
      default: [],
    },
    documentos: {
      type: [{
        nombre: { type: String, required: true },
        enlace: { type: String, default: '' },
        notas: { type: String, default: '' },
      }],
      default: [],
    },
  },
  { timestamps: true },
)

export const Proyecto =
  mongoose.models.Proyecto ?? mongoose.model('Proyecto', ProyectoSchema)
