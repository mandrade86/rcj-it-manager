import sql from 'mssql'
import hana from '@sap/hana-client'

import type { SapBiCosteoConfig, SapBiDriver } from './sapBiCosteoConfig.js'
import {
  qualifiedViewName,
  quoteAlias,
  quoteColumn,
} from './sapBiCosteoConfig.js'

export type SapBiFieldMap = Record<string, string>

function opDocNum(value: string): string {
  const raw = value.trim().replace(/\.0+$/, '')
  const m = raw.match(/(\d+)\s*$/)
  return m ? m[1]! : raw
}

export type SapBiGenericFilters = {
  cliente?: string
  codigo_cliente?: string
  receta?: string
  /** Si true, filtra receta por igualdad exacta (dropdown). */
  recetaExact?: boolean
  /** Número de factura / folio (igualdad exacta si facturaExact, si no LIKE). */
  factura?: string
  facturaExact?: boolean
  /** Orden de producción (igualdad exacta). */
  orden?: string
  /** DocEntry / OrdenId interno. */
  orden_id?: string
  desde?: string
  hasta?: string
}

function effectiveSchema(cfg: SapBiCosteoConfig): string {
  return cfg.schema?.trim() || cfg.database?.trim() || ''
}

function normalizeHanaRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    out[k.toLowerCase()] = v
  }
  return out
}

function buildSelect(fields: SapBiFieldMap, driver: SapBiDriver): string[] {
  const cols: string[] = []
  for (const [alias, colName] of Object.entries(fields)) {
    if (!colName?.trim()) continue
    const ref = quoteColumn(colName, alias, driver)
    cols.push(`${ref} AS ${quoteAlias(alias, driver)}`)
  }
  if (cols.length === 0) throw new Error('Sin columnas para consultar')
  return cols
}

type HanaConnection = ReturnType<typeof hana.createConnection>

function hanaConnect(cfg: SapBiCosteoConfig): Promise<HanaConnection> {
  return new Promise((resolve, reject) => {
    const conn = hana.createConnection()
    const params: Record<string, string> = {
      serverNode: `${cfg.host}:${cfg.port}`,
      uid: cfg.username,
      pwd: cfg.password ?? '',
    }
    const schema = effectiveSchema(cfg)
    if (schema) params.currentSchema = schema
    conn.connect(params, (err: Error | null) => {
      if (err) reject(err)
      else resolve(conn)
    })
  })
}

function hanaExec(conn: HanaConnection, query: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    if (params.length === 0) {
      conn.exec(query, (err: Error | null, rows: Record<string, unknown>[]) => {
        if (err) reject(err)
        else resolve(rows ?? [])
      })
      return
    }
    conn.prepare(query, (err: Error | null, stmt: { exec: Function; drop: Function }) => {
      if (err) {
        reject(err)
        return
      }
      stmt.exec(params, (execErr: Error | null, rows: Record<string, unknown>[]) => {
        stmt.drop()
        if (execErr) reject(execErr)
        else resolve(rows ?? [])
      })
    })
  })
}

function hanaDisconnect(conn: HanaConnection): Promise<void> {
  return new Promise((resolve) => {
    conn.disconnect(() => resolve())
  })
}

function mapRows(
  rows: Record<string, unknown>[],
  driver: SapBiDriver,
): Record<string, unknown>[] {
  return rows.map((row) => (driver === 'hana' ? normalizeHanaRow(row) : row))
}

function applyFilters(
  fields: SapBiFieldMap,
  filters: SapBiGenericFilters,
  driver: SapBiDriver,
): { where: string[]; params: unknown[] } {
  const where: string[] = []
  const params: unknown[] = []

  const colCliente = fields.cliente ? quoteColumn(fields.cliente, 'cliente', driver) : null
  const colCodigoCliente = fields.codigo_cliente
    ? quoteColumn(fields.codigo_cliente, 'codigo_cliente', driver)
    : null
  const colReceta = fields.receta_code ? quoteColumn(fields.receta_code, 'receta', driver) : null
  const colFecha = fields.fecha ? quoteColumn(fields.fecha, 'fecha', driver) : null
  const colFactura = fields.factura ? quoteColumn(fields.factura, 'factura', driver) : null
  const colOrden =
    fields.orden_produccion
      ? quoteColumn(fields.orden_produccion, 'orden_produccion', driver)
      : fields.orden
        ? quoteColumn(fields.orden, 'orden', driver)
        : null
  const colOrdenId = fields.orden_id ? quoteColumn(fields.orden_id, 'orden_id', driver) : null

  if (filters.codigo_cliente?.trim() && colCodigoCliente) {
    where.push(`${colCodigoCliente} = ?`)
    params.push(filters.codigo_cliente.trim())
  } else if (filters.cliente?.trim() && colCliente) {
    where.push(`${colCliente} LIKE ?`)
    params.push(`%${filters.cliente.trim()}%`)
  }
  if (filters.receta?.trim() && colReceta) {
    if (filters.recetaExact) {
      where.push(`${colReceta} = ?`)
      params.push(filters.receta.trim())
    } else {
      where.push(`${colReceta} LIKE ?`)
      params.push(`%${filters.receta.trim()}%`)
    }
  }
  if (filters.factura?.trim() && colFactura) {
    if (filters.facturaExact) {
      where.push(`TO_VARCHAR(${colFactura}) = ?`)
      params.push(filters.factura.trim())
    } else {
      where.push(`TO_VARCHAR(${colFactura}) LIKE ?`)
      params.push(`%${filters.factura.trim()}%`)
    }
  }
  if (filters.orden?.trim() && colOrden) {
    const o = filters.orden.trim()
    const digits = opDocNum(o)
    if (digits && digits !== o) {
      where.push(
        `(TO_VARCHAR(${colOrden}) = ? OR TO_VARCHAR(${colOrden}) LIKE ? OR TO_VARCHAR(${colOrden}) = ?)`,
      )
      params.push(o, `%${digits}`, digits)
    } else {
      where.push(`TO_VARCHAR(${colOrden}) = ?`)
      params.push(o)
    }
  }
  if (filters.orden_id?.trim() && colOrdenId) {
    where.push(`TO_VARCHAR(${colOrdenId}) = ?`)
    params.push(filters.orden_id.trim())
  }
  if (filters.desde?.trim() && colFecha) {
    const d = new Date(filters.desde)
    if (!Number.isNaN(d.getTime())) {
      where.push(`${colFecha} >= ?`)
      params.push(d.toISOString().slice(0, 10))
    }
  }
  if (filters.hasta?.trim() && colFecha) {
    const d = new Date(filters.hasta)
    if (!Number.isNaN(d.getTime())) {
      where.push(`${colFecha} <= ?`)
      params.push(d.toISOString().slice(0, 10))
    }
  }

  return { where, params }
}

async function queryMssqlGeneric(
  cfg: SapBiCosteoConfig,
  viewName: string,
  fields: SapBiFieldMap,
  filters: SapBiGenericFilters,
): Promise<Record<string, unknown>[]> {
  const driver: SapBiDriver = 'mssql'
  const pool = new sql.ConnectionPool({
    server: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.username,
    password: cfg.password ?? '',
    options: {
      encrypt: cfg.encrypt,
      trustServerCertificate: cfg.trustServerCertificate,
      enableArithAbort: true,
    },
    connectionTimeout: 20000,
    requestTimeout: 120000,
  })

  await pool.connect()
  try {
    const schema = effectiveSchema(cfg) || 'dbo'
    const view = qualifiedViewName(schema, viewName, driver)
    const selectCols = buildSelect(fields, driver).join(', ')
    const where: string[] = []
    const request = pool.request()

    const colCliente = fields.cliente ? quoteColumn(fields.cliente, 'cliente', driver) : null
    const colCodigoCliente = fields.codigo_cliente
      ? quoteColumn(fields.codigo_cliente, 'codigo_cliente', driver)
      : null
    const colReceta = fields.receta_code ? quoteColumn(fields.receta_code, 'receta', driver) : null
    const colFecha = fields.fecha ? quoteColumn(fields.fecha, 'fecha', driver) : null
    const colFactura = fields.factura ? quoteColumn(fields.factura, 'factura', driver) : null
    const colOrden =
      fields.orden_produccion
        ? quoteColumn(fields.orden_produccion, 'orden_produccion', driver)
        : fields.orden
          ? quoteColumn(fields.orden, 'orden', driver)
          : null
    const colOrdenId = fields.orden_id ? quoteColumn(fields.orden_id, 'orden_id', driver) : null

    if (filters.codigo_cliente?.trim() && colCodigoCliente) {
      where.push(`${colCodigoCliente} = @codigo_cliente`)
      request.input('codigo_cliente', sql.NVarChar, filters.codigo_cliente.trim())
    } else if (filters.cliente?.trim() && colCliente) {
      where.push(`${colCliente} LIKE @cliente`)
      request.input('cliente', sql.NVarChar, `%${filters.cliente.trim()}%`)
    }
    if (filters.receta?.trim() && colReceta) {
      if (filters.recetaExact) {
        where.push(`${colReceta} = @receta`)
        request.input('receta', sql.NVarChar, filters.receta.trim())
      } else {
        where.push(`${colReceta} LIKE @receta`)
        request.input('receta', sql.NVarChar, `%${filters.receta.trim()}%`)
      }
    }
    if (filters.factura?.trim() && colFactura) {
      if (filters.facturaExact) {
        where.push(`CAST(${colFactura} AS NVARCHAR(100)) = @factura`)
        request.input('factura', sql.NVarChar, filters.factura.trim())
      } else {
        where.push(`CAST(${colFactura} AS NVARCHAR(100)) LIKE @factura`)
        request.input('factura', sql.NVarChar, `%${filters.factura.trim()}%`)
      }
    }
    if (filters.orden?.trim() && colOrden) {
      const o = filters.orden.trim()
      const digits = opDocNum(o)
      if (digits && digits !== o) {
        where.push(
          `(CAST(${colOrden} AS NVARCHAR(100)) = @orden OR CAST(${colOrden} AS NVARCHAR(100)) LIKE @ordenLike OR CAST(${colOrden} AS NVARCHAR(100)) = @ordenNum)`,
        )
        request.input('orden', sql.NVarChar, o)
        request.input('ordenLike', sql.NVarChar, `%${digits}`)
        request.input('ordenNum', sql.NVarChar, digits)
      } else {
        where.push(`CAST(${colOrden} AS NVARCHAR(100)) = @orden`)
        request.input('orden', sql.NVarChar, o)
      }
    }
    if (filters.orden_id?.trim() && colOrdenId) {
      where.push(`CAST(${colOrdenId} AS NVARCHAR(100)) = @orden_id`)
      request.input('orden_id', sql.NVarChar, filters.orden_id.trim())
    }
    if (filters.desde?.trim() && colFecha) {
      const d = new Date(filters.desde)
      if (!Number.isNaN(d.getTime())) {
        where.push(`${colFecha} >= @desde`)
        request.input('desde', sql.DateTime, d)
      }
    }
    if (filters.hasta?.trim() && colFecha) {
      const d = new Date(filters.hasta)
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999)
        where.push(`${colFecha} <= @hasta`)
        request.input('hasta', sql.DateTime, d)
      }
    }

    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : ''
    const query = `SELECT ${selectCols} FROM ${view}${whereSql}`
    const result = await request.query(query)
    return mapRows((result.recordset ?? []) as Record<string, unknown>[], driver)
  } finally {
    await pool.close()
  }
}

function guidPrivilegio(err: unknown): string | null {
  const msg = err instanceof Error ? err.message : String(err)
  const m = msg.match(/guid\s+'([A-Fa-f0-9]+)'/i)
  return m?.[1] ?? null
}

function valorFila(row: Record<string, unknown>, clave: string): string {
  const hit = Object.entries(row).find(([k]) => k.toLowerCase() === clave.toLowerCase())
  return hit?.[1] == null ? '' : String(hit[1]).trim()
}

function esSi(value: string): boolean {
  return /^(true|1|yes|y)$/i.test(value)
}

/** Traduce la fila de SYS.GET_INSUFFICIENT_PRIVILEGE_ERROR_DETAILS. */
export function mensajePrivilegioInsuficiente(
  guid: string,
  row: Record<string, unknown> | null,
): string {
  if (!row) {
    return (
      `SAP HANA negó un permiso. El usuario de la conexión no pudo leer el detalle. `
      + `En el tenant, con un usuario que tenga EXECUTE sobre el procedimiento: `
      + `CALL SYS.GET_INSUFFICIENT_PRIVILEGE_ERROR_DETAILS('${guid}', ?);`
    )
  }
  const usuario = valorFila(row, 'CHECKED_USER_NAME') || valorFila(row, 'SESSION_USER_NAME') || 'de la conexión'
  const privilegio = valorFila(row, 'PRIVILEGE') || 'SELECT'
  const schema = valorFila(row, 'SCHEMA_NAME')
  const objeto = valorFila(row, 'OBJECT_NAME')
  const tipo = valorFila(row, 'OBJECT_TYPE')
  const destino = [schema, objeto].filter(Boolean).join('.')
  const analitico = esSi(valorFila(row, 'IS_MISSING_ANALYTIC_PRIVILEGE'))
  const grantOption = esSi(valorFila(row, 'IS_MISSING_GRANT_OPTION'))
  if (analitico) {
    return (
      `Al usuario ${usuario} le falta el privilegio analítico de ${destino || 'la vista'}. `
      + `Pide a basis que lo asigne en HANA. GUID ${guid}.`
    )
  }
  const grant = destino
    ? `GRANT ${privilegio} ON ${destino} TO ${usuario}${grantOption ? ' WITH GRANT OPTION' : ''};`
    : `Falta el privilegio ${privilegio} para ${usuario}.`
  return (
    `Al usuario ${usuario} le falta ${privilegio} sobre ${destino || 'un objeto de SAP'}`
    + `${tipo ? ` (${tipo})` : ''}. En HANA: ${grant} GUID ${guid}.`
  )
}

async function detallePrivilegio(
  conn: HanaConnection,
  guid: string,
): Promise<Record<string, unknown> | null> {
  if (!/^[A-Fa-f0-9]+$/.test(guid)) return null
  const result = await hanaExec(
    conn,
    `CALL SYS.GET_INSUFFICIENT_PRIVILEGE_ERROR_DETAILS('${guid}', ?)`,
  )
  let first: unknown = result[0]
  if (Array.isArray(first)) first = first[0]
  if (first && typeof first === 'object') return first as Record<string, unknown>
  return null
}

async function queryHanaGeneric(
  cfg: SapBiCosteoConfig,
  viewName: string,
  fields: SapBiFieldMap,
  filters: SapBiGenericFilters,
): Promise<Record<string, unknown>[]> {
  const driver: SapBiDriver = 'hana'
  const conn = await hanaConnect(cfg)
  try {
    const schema = effectiveSchema(cfg)
    const view = qualifiedViewName(schema, viewName, driver)
    const selectCols = buildSelect(fields, driver).join(', ')
    const { where, params } = applyFilters(fields, filters, driver)
    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : ''
    const query = `SELECT ${selectCols} FROM ${view}${whereSql}`
    const rows = await hanaExec(conn, query, params)
    return mapRows(rows, driver)
  } catch (err) {
    const guid = guidPrivilegio(err)
    if (!guid) throw err
    const row = await detallePrivilegio(conn, guid).catch(() => null)
    throw new Error(mensajePrivilegioInsuficiente(guid, row))
  } finally {
    await hanaDisconnect(conn)
  }
}

/** Lectura puntual (SELECT) contra HANA, con parámetros. */
export async function execSapBiRead(
  cfg: SapBiCosteoConfig,
  query: string,
  params: unknown[] = [],
): Promise<Record<string, unknown>[]> {
  if (!cfg.password?.trim()) throw new Error('Contraseña SAP no configurada')
  if (!/^select\b/i.test(query.trim())) {
    throw new Error('Solo se permiten consultas de lectura')
  }
  if (cfg.driver !== 'hana') {
    throw new Error('El reporte de muestras por matriz requiere la conexión SAP HANA.')
  }
  const conn = await hanaConnect(cfg)
  try {
    const rows = await hanaExec(conn, query, params)
    return mapRows(rows, 'hana')
  } finally {
    await hanaDisconnect(conn)
  }
}

export async function querySapBiGeneric(
  cfg: SapBiCosteoConfig,
  viewName: string,
  fields: SapBiFieldMap,
  filters: SapBiGenericFilters = {},
): Promise<Record<string, unknown>[]> {
  if (!cfg.password?.trim()) throw new Error('Contraseña SAP no configurada')

  if (cfg.driver === 'hana') {
    return queryHanaGeneric(cfg, viewName, fields, filters)
  }
  return queryMssqlGeneric(cfg, viewName, fields, filters)
}
