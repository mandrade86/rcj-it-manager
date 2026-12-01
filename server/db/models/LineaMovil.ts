import mongoose, { Schema } from 'mongoose'

const LineaMovilSchema = new Schema(
  {
    /** Número solo dígitos, con código de país si vino así (504…). Único. */
    numero: { type: String, required: true, unique: true, index: true },
    /** Últimos 8 dígitos, para cruzar con el teléfono del empleado. */
    clave: { type: String, default: '', index: true },
    modelo_terminal: { type: String, default: '' },
    estado_contrato: { type: String, default: '' },
    fecha_activacion: { type: Date, default: null },
    fecha_renovacion: { type: Date, default: null },
    fecha_vencimiento: { type: Date, default: null },
    nombre_plan: { type: String, default: '' },
    codigo_cliente: { type: String, default: '' },
    nombre_cliente: { type: String, default: '' },
    /** Empleado al que está asignada. Null = inventario libre. */
    empleado_id: { type: Schema.Types.ObjectId, ref: 'Empleado', default: null, index: true },
    /** maestro = salió del cruce con el teléfono; manual = la eligió alguien. */
    origen_asignacion: { type: String, enum: ['maestro', 'manual', null], default: null },
    notas: { type: String, default: '' },
    /** Comentario de quien administra las líneas (por qué se queda o se cancela). */
    observacion: { type: String, default: '' },
  },
  { timestamps: true },
)

export const LineaMovil =
  mongoose.models.LineaMovil ?? mongoose.model('LineaMovil', LineaMovilSchema)
