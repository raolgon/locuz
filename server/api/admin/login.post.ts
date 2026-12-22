import { z } from 'zod'
import {
  constantTimeEqual,
  getConfiguredAdminPassword,
  setAdminSessionCookie,
} from '../../utils/auth'
import { enforceRateLimit, getClientIp, hashIp } from '../../utils/rate-limit'

const loginSchema = z.object({
  password: z.string().min(1, 'Ingresa la contraseña').max(256),
})

const LOGIN_RATE_LIMITS = [{ limit: 5, windowSeconds: 900, label: '15 minutos' }]

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const expectedPassword = getConfiguredAdminPassword(event)
  if (!expectedPassword) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Admin no configurado',
      message: 'Configura NUXT_ADMIN_PASSWORD y NUXT_SESSION_SECRET en .dev.vars o en Cloudflare.',
    })
  }

  const clientIp = getClientIp(event)
  const ipHash = await hashIp(clientIp, String(config.ipHashSalt || 'locuz-dev'))
  await enforceRateLimit(event, {
    scope: 'admin-login',
    identifierHash: ipHash,
    windows: LOGIN_RATE_LIMITS,
  })

  const body = await readBody(event).catch(() => null)
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Contraseña requerida',
      message: 'Ingresa la contraseña de administrador.',
    })
  }

  const valid = await constantTimeEqual(parsed.data.password, expectedPassword)
  if (!valid) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Credenciales inválidas',
      message: 'La contraseña no es correcta.',
    })
  }

  await setAdminSessionCookie(event)
  return { ok: true }
})
