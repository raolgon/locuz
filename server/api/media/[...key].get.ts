import { getPhotoObject } from '../../utils/r2'
import { sanitizeMediaKey } from '../../utils/media'

/**
 * Sirve únicamente objetos bajo `public/` (desde R2 si está activo o desde D1 `photo_blobs`).
 * Nunca expone `pending/`.
 */
export default defineEventHandler(async (event) => {
  const key = sanitizeMediaKey(getRouterParam(event, 'key'))
  if (!key || !key.startsWith('public/')) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  const obj = await getPhotoObject(event, key)
  if (!obj) {
    throw createError({ statusCode: 404, statusMessage: 'Archivo no encontrado' })
  }

  setHeader(event, 'Content-Type', obj.contentType)
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return obj.body
})
