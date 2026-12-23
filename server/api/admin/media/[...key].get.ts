import { getPhotoObject, isR2ManagedKey } from '../../../utils/r2'
import { sanitizeMediaKey } from '../../../utils/media'

/**
 * Sirve imágenes `pending/` o `public/` exclusivamente para administradores autenticados
 * (desde R2 si está activo o desde D1 `photo_blobs`).
 */
export default defineEventHandler(async (event) => {
  const key = sanitizeMediaKey(getRouterParam(event, 'key'))
  if (!key || !isR2ManagedKey(key)) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  const obj = await getPhotoObject(event, key)
  if (!obj) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  setHeader(event, 'Content-Type', obj.contentType)
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return obj.body
})
