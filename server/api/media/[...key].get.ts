import { getPhotosBucket } from '../../utils/r2'
import { sanitizeMediaKey } from '../../utils/media'

/**
 * Sirve únicamente objetos bajo `public/` desde R2 (útil en local y cuando no hay dominio CDN de R2).
 * Nunca expone `pending/`.
 */
export default defineEventHandler(async (event) => {
  const key = sanitizeMediaKey(getRouterParam(event, 'key'))
  if (!key || !key.startsWith('public/')) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  const bucket = getPhotosBucket(event)
  const obj = await bucket.get(key)
  if (!obj) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  setHeader(event, 'Content-Type', obj.httpMetadata?.contentType ?? 'image/webp')
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return obj.body
})
