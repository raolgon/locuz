/**
 * Resuelve una clave de imagen aprobada a una URL pública servible.
 * - `demo/...` -> archivos estáticos de ejemplo en `public/demo/`
 * - `public/...` -> `${mediaBaseUrl}/public/...` en producción o `/api/media/public/...` en local
 * - `pending/...` -> nunca se expone públicamente
 */
export function resolvePublicMediaUrl(key: string, mediaBaseUrl = ''): string {
  if (key.startsWith('http://') || key.startsWith('https://') || key.startsWith('/')) {
    return key
  }
  if (key.startsWith('demo/')) {
    return `/${key}`
  }
  if (key.startsWith('public/')) {
    const base = mediaBaseUrl.trim().replace(/\/+$/, '')
    return base ? `${base}/${key}` : `/api/media/${key}`
  }
  return ''
}

/**
 * Resuelve una clave para el panel de moderación autenticado (incluye `pending/`).
 */
export function resolveAdminMediaUrl(key: string): string {
  if (key.startsWith('demo/')) {
    return `/${key}`
  }
  if (key.startsWith('pending/') || key.startsWith('public/')) {
    return `/api/admin/media/${key}`
  }
  return ''
}

export function sanitizeMediaKey(raw: string | undefined): string | null {
  if (!raw) return null
  const decoded = decodeURIComponent(raw).replace(/^\/+/, '')
  if (decoded.length === 0 || decoded.includes('..') || decoded.includes('\\')) {
    return null
  }
  return decoded
}
