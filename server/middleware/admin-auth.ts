import { isAdminAuthenticated } from '../utils/auth'

const PUBLIC_ADMIN_PATHS = new Set([
  '/api/admin/login',
  '/api/admin/logout',
  '/api/admin/session',
])

export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/admin/')) return
  if (PUBLIC_ADMIN_PATHS.has(path)) return

  const ok = await isAdminAuthenticated(event)
  if (!ok) {
    throw createError({
      statusCode: 401,
      statusMessage: 'No autorizado',
      message: 'Inicia sesión para acceder al panel de moderación.',
    })
  }
})
