import mongoose, { Schema } from 'mongoose'

/** Contrato de gasto IT centralizado (licencia, enlace, cloud, soporte). */
const ContratoGastoItSchema = new Schema(
  {
    proveedor: { type: String, required: true, trim: true },
    ceco: { type: String, default: '', trim: true },
    objeto: { type: String, default: '' },
    monto_anual: { type: Number, default: 0 },
    moneda: { type: String, enum: ['USD', 'HNL'], default: 'USD' },
    fecha_inicio: { type: Date, default: null },
    fecha_fin: { type: Date, default: null },
    renovacion_automatica: { type: Boolean, default: false },
    estado: {
      type: String,
      enum: ['Vigente', 'Por vencer', 'Vencido', 'En negociación'],
      default: 'Vigente',
    },
    notas: { type: String, default: '' },
    origen: { type: String, enum: ['manual', 'sap'], default: 'manual' },
  },
  { timestamps: true },
)

ContratoGastoItSchema.index({ proveedor: 1, ceco: 1 })

export const ContratoGastoIt =
  mongoose.models.ContratoGastoIt
  ?? mongoose.model('ContratoGastoIt', ContratoGastoItSchema)
