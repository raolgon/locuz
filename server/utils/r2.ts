import type { H3Event } from 'h3'
import { getCloudflareEnv, getD1 } from './db'

/**
 * Límite seguro por fila en Cloudflare D1 (techo real de 1 MB por fila/parámetro).
 * Cuando R2 (`PHOTOS_BUCKET`) está habilitado se permite hasta MAX_IMAGE_BYTES (2 MB).
 */
export const MAX_D1_BLOB_BYTES = 900 * 1024

export interface StoredPhotoObject {
  body: ReadableStream | Uint8Array
  contentType: string
}

export function isR2ManagedKey(key: string): boolean {
  return key.startsWith('pending/') || key.startsWith('public/')
}

export function hasPhotosBucket(event: H3Event): boolean {
  return Boolean(getCloudflareEnv(event).PHOTOS_BUCKET)
}

export function getOptionalPhotosBucket(event: H3Event): R2Bucket | null {
  return getCloudflareEnv(event).PHOTOS_BUCKET ?? null
}

/**
 * Normaliza valores BLOB devueltos por D1 (Miniflare local devuelve Uint8Array/ArrayBuffer,
 * mientras que D1 remoto puede devolver number[]).
 */
function toUint8Array(raw: unknown): Uint8Array | null {
  if (!raw) return null
  if (raw instanceof Uint8Array) return raw
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw)
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
  }
  if (Array.isArray(raw)) {
    return Uint8Array.from(raw)
  }
  return null
}

async function getD1Blob(
  event: H3Event,
  key: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const d1 = getD1(event)
  const row = await d1
    .prepare('SELECT mime_type, data FROM photo_blobs WHERE key = ?')
    .bind(key)
    .first<{ mime_type: string; data: unknown }>()
  if (!row) return null
  const bytes = toUint8Array(row.data)
  if (!bytes) return null
  return {
    data: bytes,
    contentType: row.mime_type || 'image/webp',
  }
}

/**
 * Lee una imagen desde R2 si está configurado, con respaldo automático a D1 (`photo_blobs`)
 * para que las fotos subidas antes de activar R2 sigan cargando sin interrupción.
 */
export async function getPhotoObject(
  event: H3Event,
  key: string,
): Promise<StoredPhotoObject | null> {
  const bucket = getOptionalPhotosBucket(event)
  if (bucket) {
    const obj = await bucket.get(key)
    if (obj) {
      return {
        body: obj.body,
        contentType: obj.httpMetadata?.contentType ?? 'image/webp',
      }
    }
  }

  const d1Obj = await getD1Blob(event, key)
  if (d1Obj) {
    return {
      body: d1Obj.data,
      contentType: d1Obj.contentType,
    }
  }

  return null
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
  const imageKey = `pending/${params.id}.${params.imageExt}`
  const thumbKey = `pending/${params.id}-thumb.${params.thumbExt}`
  const bucket = getOptionalPhotosBucket(event)

  if (bucket) {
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

  // Modo sin R2: almacena en D1 (`photo_blobs`) con verificación de límite seguro
  if (
    params.imageData.byteLength > MAX_D1_BLOB_BYTES ||
    params.thumbData.byteLength > MAX_D1_BLOB_BYTES
  ) {
    throw createError({
      statusCode: 413,
      statusMessage: 'Imagen demasiado pesada',
      message: 'La imagen procesada supera el límite temporal de 900 KB sin R2. Intenta recortarla ligeramente.',
    })
  }

  const d1 = getD1(event)
  const now = Math.floor(Date.now() / 1000)
  await d1.batch([
    d1
      .prepare(
        'INSERT OR REPLACE INTO photo_blobs (key, mime_type, data, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(imageKey, params.imageMime, params.imageData, now),
    d1
      .prepare(
        'INSERT OR REPLACE INTO photo_blobs (key, mime_type, data, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(thumbKey, params.thumbMime, params.thumbData, now),
  ])

  return { imageKey, thumbKey }
}

async function copyPendingKeyToPublicR2(
  event: H3Event,
  bucket: R2Bucket,
  key: string,
): Promise<string> {
  if (!key.startsWith('pending/')) {
    return key
  }
  const destKey = `public/${key.slice('pending/'.length)}`
  const obj = await bucket.get(key)
  if (obj) {
    const buffer = await obj.arrayBuffer()
    await bucket.put(destKey, buffer, {
      httpMetadata: {
        contentType: obj.httpMetadata?.contentType ?? 'image/webp',
        cacheControl: 'public, max-age=31536000, immutable',
      },
    })
    return destKey
  }

  // Si ya había sido movido previamente en un reintento, comprobamos el destino
  const existing = await bucket.head(destKey)
  if (existing) return destKey

  // Transición híbrida: si la foto pendiente se subió antes de activar R2, la promovemos directo a R2
  const d1Obj = await getD1Blob(event, key)
  if (d1Obj) {
    await bucket.put(destKey, d1Obj.data, {
      httpMetadata: {
        contentType: d1Obj.contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    })
    await getD1(event).prepare('DELETE FROM photo_blobs WHERE key = ?').bind(key).run().catch(() => {})
    return destKey
  }

  throw createError({
    statusCode: 404,
    statusMessage: 'Archivo no encontrado',
    message: `No se encontró el objeto ${key} para aprobar la foto.`,
  })
}

async function promotePendingKeyInD1(event: H3Event, key: string): Promise<string> {
  if (!key.startsWith('pending/')) {
    return key
  }
  const destKey = `public/${key.slice('pending/'.length)}`
  const d1 = getD1(event)

  const res = await d1
    .prepare('UPDATE photo_blobs SET key = ? WHERE key = ?')
    .bind(destKey, key)
    .run()

  if ((res.meta?.changes ?? 0) > 0) {
    return destKey
  }

  // Idempotencia si ya existía en destino
  const existing = await d1
    .prepare('SELECT 1 FROM photo_blobs WHERE key = ?')
    .bind(destKey)
    .first()
  if (existing) return destKey

  throw createError({
    statusCode: 404,
    statusMessage: 'Archivo no encontrado en D1',
    message: `No se encontró el objeto ${key} para aprobar la foto.`,
  })
}

/**
 * Mueve `pending/...` a `public/...` en R2 o en D1 (`photo_blobs`) según esté configurado.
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

  const bucket = getOptionalPhotosBucket(event)
  if (bucket) {
    const [newImageKey, newThumbKey] = await Promise.all([
      copyPendingKeyToPublicR2(event, bucket, imageKey),
      copyPendingKeyToPublicR2(event, bucket, thumbKey),
    ])

    const toDelete: string[] = []
    if (imageKey.startsWith('pending/')) toDelete.push(imageKey)
    if (thumbKey.startsWith('pending/')) toDelete.push(thumbKey)
    if (toDelete.length > 0) {
      await bucket.delete(toDelete).catch(() => {})
    }

    return { imageKey: newImageKey, thumbKey: newThumbKey }
  }

  const [newImageKey, newThumbKey] = await Promise.all([
    promotePendingKeyInD1(event, imageKey),
    promotePendingKeyInD1(event, thumbKey),
  ])

  return { imageKey: newImageKey, thumbKey: newThumbKey }
}

export async function deletePhotoObjects(event: H3Event, keys: string[]): Promise<void> {
  const managed = keys.filter(isR2ManagedKey)
  if (managed.length === 0) return

  const bucket = getOptionalPhotosBucket(event)
  if (bucket) {
    await bucket.delete(managed).catch(() => {})
  }

  const d1 = getD1(event)
  await d1.batch(
    managed.map((k) => d1.prepare('DELETE FROM photo_blobs WHERE key = ?').bind(k)),
  )
}
