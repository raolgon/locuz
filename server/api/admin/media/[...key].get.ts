import { getPhotosBucket, isR2ManagedKey } from '../../../utils/r2'
import { sanitizeMediaKey } from '../../../utils/media'

/**
 * Sirve imágenes `pending/` o `public/` exclusivamente para administradores autenticados.
 */
export default defineEventHandler(async (event) => {
  const key = sanitizeMediaKey(getRouterParam(event, 'key'))
  if (!key || !isR2ManagedKey(key)) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  const bucket = getPhotosBucket(event)
  const obj = await bucket.get(key)
  if (!obj) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  setHeader(event, 'Content-Type', obj.httpMetadata?.contentType ?? 'image/webp')
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return obj.body
})
