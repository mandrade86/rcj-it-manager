import 'dotenv/config'

import cors from 'cors'
import express from 'express'
import fs from 'fs'
import https from 'https'
import mongoose from 'mongoose'
import path from 'path'

import { connectDb } from './db/connection.js'
import './db/models/index.js'
import { ensurePresupuestoIndexes } from './db/models/GastosItPresupuesto.js'
import {
  ensureDepartamentos,
  ensureEjesProyecto,
  ensureEhrCompanyListConfig,
  ensureDescriptoresPuesto,
  ensureKpisIniciales,
  ensureMetasDepartamentosIniciales,
  ensurePerfilesPuesto,
  ensurePlantillasCarrera,
  ensureITArquitecturaData,
  ensureSapBiCosteoPermisos,
  ensureCostosItPermisos,
  ensureRolesYAdmin,
  ensureRubricasPorPerfil,
  ensureRubricasPorPuesto,
} from './db/initData.js'
import { isAdLoginEnabled } from './utils/ehrAuth.js'
import { requireAuth } from './middleware/requireAuth.js'
import { authRouter } from './routes/auth.js'
import { auditoriaRouter } from './routes/auditoria.js'
import { buscarRouter } from './routes/buscar.js'
import { auditMutations } from './utils/auditoria.js'
import { dashboardRouter } from './routes/dashboard.js'
import { workspaceConfigRouter } from './routes/workspaceConfig.js'
import { tareaEstadosRouter } from './routes/tareaEstados.js'
import { ehrRouter } from './routes/ehr.js'
import { empleadosRouter } from './routes/empleados.js'
import { gastosRouter } from './routes/gastos.js'
import { itArquitecturaRouter } from './routes/itArquitectura.js'
import { sistemasItRouter } from './routes/sistemasIt.js'
import { lineasMovilesRouter } from './routes/lineasMoviles.js'
import { kpiRegistrosRouter } from './routes/kpiRegistros.js'
import { kpisRouter } from './routes/kpis.js'
import { metasRouter } from './routes/metas.js'
import { costeoMuestrasRouter } from './routes/costeoMuestras.js'
import { costosItRouter } from './routes/costosIt.js'
import { capacitacionColaboradoresRouter } from './routes/capacitacionColaboradores.js'
import { capacitacionesRouter } from './routes/capacitaciones.js'
import { colaboradoresRouter } from './routes/colaboradores.js'
import { departamentosRouter } from './routes/departamentos.js'
import { ejesProyectoRouter } from './routes/ejesProyecto.js'
import { empresasRouter } from './routes/empresas.js'
import { descriptoresPuestoRouter } from './routes/descriptoresPuesto.js'
import { evaluacionesRouter } from './routes/evaluaciones.js'
import { evaluacionesKpiRouter } from './routes/evaluacionesKpi.js'
import { perfilesPuestoRouter } from './routes/perfilesPuesto.js'
import { plantillasCarreraRouter } from './routes/plantillasCarrera.js'
import { planCarreraRouter } from './routes/planCarrera.js'
import { proveedoresCapacitacionRouter } from './routes/proveedoresCapacitacion.js'
import { proyectosRouter } from './routes/proyectos.js'
import { rolesRouter } from './routes/roles.js'
import { tareasRouter } from './routes/tareas.js'
import { usuariosRouter } from './routes/usuarios.js'
import { vacacionesRouter } from './routes/vacaciones.js'
import { pmoRouter } from './routes/pmo.js'
import { eticketServiciosRouter } from './routes/eticketServicios.js'
import { handlePmoBotMessages, isPmoBotConfigured } from './utils/pmoBot.js'
import { enviarDigestsPmo, startPmoDigestCron } from './utils/pmoDigest.js'
import { startEticketSyncCron } from './utils/eticketSync.js'
import { ADJUNTOS_TAREAS_DIR } from './utils/multerAdjuntosTareas.js'
import { ADJUNTOS_PROYECTOS_DIR } from './utils/multerAdjuntosProyectos.js'
import { CERTS_DIR } from './utils/multerCertificados.js'
import { buildCorsOrigins } from './utils/corsOrigins.js'
import { mountClientApp } from './utils/serveClient.js'
import { sincronizarEmpleadosDepartamentoDesdeEhr } from './utils/sincronizarEmpleadoDepartamentoEhr.js'

const PORT = Number(process.env.PORT) || 3001
const HOST = process.env.HOST ?? '0.0.0.0'
const INIT_DATA_ON_START = process.env.INIT_DATA_ON_START === 'true'

const CORS_ORIGINS = buildCorsOrigins()

const app = express()
// Vite pone crossorigin en /assets: un Error en el callback de cors → HTTP 500.
// SPA/assets reflejan Origin; /api usa lista blanca (sin lanzar Error).
const apiCors = cors({
  origin(origin, callback) {
    if (!origin || CORS_ORIGINS.includes(origin)) {
      callback(null, true)
      return
    }
    console.warn(`CORS rechazado: ${origin} (permitidos: ${CORS_ORIGINS.join(', ')})`)
    callback(null, false)
  },
  credentials: true,
})
const spaCors = cors({
  origin: true,
  credentials: true,
})
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    return apiCors(req, res, next)
  }
  return spaCors(req, res, next)
})
app.use(express.json({ limit: '2mb' }))
app.use('/api/certificados', express.static(CERTS_DIR))
app.use('/api/adjuntos-tareas', express.static(ADJUNTOS_TAREAS_DIR))
app.use('/api/adjuntos-proyectos', express.static(ADJUNTOS_PROYECTOS_DIR))

// Public routes (no auth required)
app.get('/api/health', (_req, res) => {
  const mongo =
    mongoose.connection.readyState === 1
      ? 'connected'
      : mongoose.connection.readyState === 2
        ? 'connecting'
        : 'disconnected'
  res.json({ ok: true, mongo })
})
app.use('/api/auth', authRouter)

// PMO bot (Bot Framework) y digest (clave compartida) — sin JWT de portal
app.post('/api/pmo/messages', (req, res, next) => {
  void handlePmoBotMessages(req, res).catch(next)
})
app.get('/api/pmo/bot-status', (_req, res) => {
  res.json({
    ok: true,
    bot_configurado: isPmoBotConfigured(),
    messaging_path: '/api/pmo/messages',
  })
})
/** Diagnóstico IIS/Sophos: ¿llega Authorization a Node? (no expone el token) */
app.get('/api/pmo/headers-echo', (req, res) => {
  const names = Object.keys(req.headers).sort()
  res.json({
    ok: true,
    authorization: Boolean(req.headers.authorization),
    x_authorization: Boolean(req.headers['x-authorization']),
    header_names: names,
  })
})
app.post('/api/pmo/digest/enviar', async (req, res, next) => {
  try {
    const key = (process.env.PMO_DIGEST_KEY ?? '').trim()
    const provided = String(req.headers['x-pmo-digest-key'] ?? req.query.key ?? '').trim()
    if (!key || provided !== key) {
      res.status(401).json({ error: 'Clave de digest inválida (x-pmo-digest-key).' })
      return
    }
    const result = await enviarDigestsPmo()
    res.json({ ok: true, ...result })
  } catch (err) {
    next(err)
  }
})

// All other /api routes require authentication
app.use('/api', requireAuth)
app.use('/api', auditMutations)

app.use('/api/departamentos', departamentosRouter)
app.use('/api/ejes-proyecto', ejesProyectoRouter)
app.use('/api/empresas', empresasRouter)
app.use('/api/descriptores-puesto', descriptoresPuestoRouter)
app.use('/api/ehr', ehrRouter)
app.use('/api/empleados', empleadosRouter)
app.use('/api/perfiles-puesto', perfilesPuestoRouter)
app.use('/api/plantillas-carrera', plantillasCarreraRouter)
app.use('/api/roles', rolesRouter)
app.use('/api/usuarios', usuariosRouter)
app.use('/api/dashboard', dashboardRouter)
app.use('/api/auditoria', auditoriaRouter)
app.use('/api/buscar', buscarRouter)
app.use('/api/config/workspace', workspaceConfigRouter)
app.use('/api/config/tarea-estados', tareaEstadosRouter)
app.use('/api/gastos', gastosRouter)
app.use('/api/costeo-muestras', costeoMuestrasRouter) // BI: consumo real OP + OP vs receta
app.use('/api/costos-it', costosItRouter) // Control gastos departamento IT desde SAP HANA
app.use('/api/it', itArquitecturaRouter)
app.use('/api/sistemas-it', sistemasItRouter)
app.use('/api/lineas', lineasMovilesRouter)
app.use('/api/kpi-registros', kpiRegistrosRouter)
app.use('/api/kpis', kpisRouter)
app.use('/api/metas', metasRouter)
app.use('/api/capacitacion-colaboradores', capacitacionColaboradoresRouter)
app.use('/api/capacitaciones', capacitacionesRouter)
app.use('/api/proveedores-capacitacion', proveedoresCapacitacionRouter)
app.use('/api/colaboradores', colaboradoresRouter)
app.use('/api/evaluaciones', evaluacionesRouter)
app.use('/api/evaluaciones-kpi', evaluacionesKpiRouter)
app.use('/api/plan-carrera', planCarreraRouter)
app.use('/api/proyectos', proyectosRouter)
app.use('/api/tareas', tareasRouter)
app.use('/api/vacaciones', vacacionesRouter)
app.use('/api/pmo', pmoRouter)
app.use('/api/eticket/servicios', eticketServiciosRouter)

const clientMounted = mountClientApp(app)
if (clientMounted) {
  console.log('Frontend estático — client/dist')
}

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err instanceof SyntaxError && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Solicitud inválida. Vuelve a intentar el inicio de sesión.' })
      return
    }
    if (err instanceof mongoose.Error.ValidationError) {
      res.status(400).json({ error: 'Error de validación', detalle: err.message })
      return
    }
    const code = (err as { code?: number }).code
    if (code === 11000) {
      res.status(409).json({ error: 'Registro duplicado (clave única existente)' })
      return
    }
    console.error(err)
    const detalle = err instanceof Error ? err.message : String(err)
    res.status(500).json({
      error: 'Error interno del servidor',
      detalle,
    })
  },
)

function logAuthMode() {
  const platform = isAdLoginEnabled() ? false : true
  const ad = isAdLoginEnabled()
  const fallback = process.env.AUTH_LOCAL_FALLBACK === 'true'
  console.log(
    `Auth: ${platform ? 'IT Manager (correo + contraseña local)' : `Active Directory (fallback local=${fallback})`}`,
  )
}

async function runStartupMigrations() {
  try {
    await ensureSapBiCosteoPermisos()
    await ensureCostosItPermisos()
    await ensurePresupuestoIndexes()
  } catch (err) {
    console.error('Error en migraciones ligeras (la API sigue activa):', err)
  }
}

async function runStartupTasks() {
  try {
    await ensureDepartamentos()
    await sincronizarEmpleadosDepartamentoDesdeEhr()
    await ensureEjesProyecto()
    await ensureEhrCompanyListConfig()
    await ensureDescriptoresPuesto()
    await ensureRubricasPorPuesto()
    await ensurePerfilesPuesto()
    await ensureRubricasPorPerfil()
    await ensurePlantillasCarrera()
    await ensureRolesYAdmin()
    await ensureITArquitecturaData()
    await ensureMetasDepartamentosIniciales()
    await ensureKpisIniciales()
    console.log('Datos iniciales listos.')
  } catch (err) {
    console.error('Error en tareas de inicio (la API sigue activa):', err)
  }
}

function startPmoBotHttpsIfConfigured(): https.Server | null {
  // Bypass IIS/ARR: Azure → https://portal:3443/api/pmo/messages (Authorization intacto)
  const botPort = Number(process.env.PMO_BOT_HTTPS_PORT || 0)
  if (!botPort) return null

  const passphrase = process.env.PMO_BOT_SSL_PASSPHRASE ?? ''
  const pfxPath = (process.env.PMO_BOT_SSL_PFX || '').trim()
  const keyPath = (process.env.PMO_BOT_SSL_KEY || '').trim()
  const certPath = (process.env.PMO_BOT_SSL_CERT || '').trim()

  const resolvePath = (p: string) => (path.isAbsolute(p) ? p : path.resolve(process.cwd(), p))

  let tlsOpts: https.ServerOptions | null = null
  try {
    if (keyPath && certPath) {
      const keyFile = resolvePath(keyPath)
      const certFile = resolvePath(certPath)
      if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
        console.warn(`PMO_BOT_SSL_KEY/CERT no existen: ${keyFile} / ${certFile}`)
        return null
      }
      tlsOpts = {
        key: fs.readFileSync(keyFile),
        cert: fs.readFileSync(certFile),
      }
      console.log(`PMO bot TLS: PEM key/cert (${keyFile})`)
    } else if (pfxPath) {
      const resolved = resolvePath(pfxPath)
      if (!fs.existsSync(resolved)) {
        console.warn(`PMO_BOT_SSL_PFX no existe: ${resolved}`)
        return null
      }
      tlsOpts = {
        pfx: fs.readFileSync(resolved),
        passphrase,
      }
      console.log(`PMO bot TLS: PFX (${resolved})`)
    } else {
      console.warn('PMO_BOT_HTTPS_PORT definido pero falta PMO_BOT_SSL_PFX o PMO_BOT_SSL_KEY+CERT')
      return null
    }
  } catch (err) {
    console.error('PMO bot TLS: no se pudo cargar el certificado:', err)
    return null
  }

  const server = https.createServer(tlsOpts, app)
  server.on('tlsClientError', (err) => {
    console.error('[pmo-bot-https] tlsClientError:', err.message)
  })
  server.on('error', (err) => {
    console.error('[pmo-bot-https] server error:', err)
  })
  server.listen(botPort, HOST, () => {
    console.log(
      `PMO Personal bot HTTPS (bypass IIS): https://${HOST}:${botPort}/api/pmo/messages`,
    )
  })
  return server
}

async function main() {
  const server = app.listen(PORT, HOST, () => {
    console.log(`RCJ IT Manager — http://${HOST}:${PORT}`)
    logAuthMode()
    if (process.env.NODE_ENV === 'production') {
      console.log(`CORS: ${CORS_ORIGINS.join(', ')}`)
    }
  })
  const botHttps = startPmoBotHttpsIfConfigured()

  const shutdown = () => {
    botHttps?.close()
    server.close(() => process.exit(0))
  }
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)

  void connectDb()
    .then(() => {
      void runStartupMigrations()
      if (INIT_DATA_ON_START) {
        void runStartupTasks()
      } else {
        console.log('Carga de datos iniciales desactivada (INIT_DATA_ON_START=false).')
      }
      startPmoDigestCron()
      startEticketSyncCron()
      if (isPmoBotConfigured()) {
        console.log('PMO Personal bot: endpoint /api/pmo/messages listo')
      } else {
        console.log('PMO Personal bot: sin PMO_BOT_APP_ID/PASSWORD (solo API REST y digests)')
      }
    })
    .catch((err) => {
      console.error('No se pudo conectar a MongoDB:', err)
    })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

