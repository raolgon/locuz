import type { H3Event } from 'h3'
import { getCloudflareEnv } from './db'

export function isR2ManagedKey(key: string): boolean {
  return key.startsWith('pending/') || key.startsWith('public/')
}

export function getPhotosBucket(event: H3Event): R2Bucket {
  const { PHOTOS_BUCKET } = getCloudflareEnv(event)
  if (!PHOTOS_BUCKET) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Binding R2 "PHOTOS_BUCKET" no disponible',
      message:
        'No se encontró el binding PHOTOS_BUCKET en event.context.cloudflare.env. Verifica wrangler.jsonc.',
    })
  }
  return PHOTOS_BUCKET
}

export async function putPendingPhotoObjects(
  event: H3Event,
  params: {
    id: string
    imageData: Uint8Array
    imageMime: string
    imageExt: string
    thumbData: Uint8Array
    thumbMime: string
    thumbExt: string
  },
): Promise<{ imageKey: string; thumbKey: string }> {
  const bucket = getPhotosBucket(event)
  const imageKey = `pending/${params.id}.${params.imageExt}`
  const thumbKey = `pending/${params.id}-thumb.${params.thumbExt}`

  await Promise.all([
    bucket.put(imageKey, params.imageData, {
      httpMetadata: { contentType: params.imageMime },
    }),
    bucket.put(thumbKey, params.thumbData, {
      httpMetadata: { contentType: params.thumbMime },
    }),
  ])

  return { imageKey, thumbKey }
}

async function copyPendingKeyToPublic(bucket: R2Bucket, key: string): Promise<string> {
  if (!key.startsWith('pending/')) {
    return key
  }
  const destKey = `public/${key.slice('pending/'.length)}`
  const obj = await bucket.get(key)
  if (!obj) {
    // Si ya había sido movido previamente en un reintento, comprobamos el destino
    const existing = await bucket.head(destKey)
    if (existing) return destKey
    throw createError({
      statusCode: 404,
      statusMessage: 'Archivo no encontrado en R2',
      message: `No se encontró el objeto ${key} para aprobar la foto.`,
    })
  }
  const buffer = await obj.arrayBuffer()
  await bucket.put(destKey, buffer, {
    httpMetadata: {
      contentType: obj.httpMetadata?.contentType ?? 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
    },
  })
  return destKey
}

/**
 * Mueve `pending/...` a `public/...` en R2 y borra las copias pendientes.
 * Si las claves son `demo/...` o ya están en `public/...`, las devuelve sin cambios.
 */
export async function promotePendingPhotoObjects(
  event: H3Event,
  imageKey: string,
  thumbKey: string,
): Promise<{ imageKey: string; thumbKey: string }> {
  if (!imageKey.startsWith('pending/') && !thumbKey.startsWith('pending/')) {
    return { imageKey, thumbKey }
  }

  const bucket = getPhotosBucket(event)
  const [newImageKey, newThumbKey] = await Promise.all([
    copyPendingKeyToPublic(bucket, imageKey),
    copyPendingKeyToPublic(bucket, thumbKey),
  ])

  const toDelete: string[] = []
  if (imageKey.startsWith('pending/')) toDelete.push(imageKey)
  if (thumbKey.startsWith('pending/')) toDelete.push(thumbKey)
  if (toDelete.length > 0) {
    await bucket.delete(toDelete).catch(() => {})
  }

  return { imageKey: newImageKey, thumbKey: newThumbKey }
}

export async function deletePhotoObjects(event: H3Event, keys: string[]): Promise<void> {
  const managed = keys.filter(isR2ManagedKey)
  if (managed.length === 0) return
  const bucket = getPhotosBucket(event)
  await bucket.delete(managed)
}
