import mongoose, { Schema } from 'mongoose'

/** Compromiso de pago del CECO que todavía no está en el gasto contabilizado de SAP. */
const PagoPendienteCecoSchema = new Schema(
  {
    proveedor: { type: String, required: true, trim: true },
    concepto: { type: String, default: '', trim: true },
    ceco: { type: String, default: '6000', trim: true },
    monto: { type: Number, default: 0 },
    moneda: { type: String, enum: ['USD', 'HNL'], default: 'USD' },
    frecuencia: { type: String, enum: ['unico', 'mensual', 'anual'], default: 'unico' },
    fecha_vencimiento: { type: Date, default: null },
    documento: { type: String, default: '', trim: true },
    estado: { type: String, enum: ['Pendiente', 'Programado', 'Pagado'], default: 'Pendiente' },
    incluye_presupuesto: { type: Boolean, default: true },
    notas: { type: String, default: '' },
  },
  { timestamps: true },
)

PagoPendienteCecoSchema.index({ ceco: 1, estado: 1 })

export const PagoPendienteCeco =
  mongoose.models.PagoPendienteCeco
  ?? mongoose.model('PagoPendienteCeco', PagoPendienteCecoSchema)
