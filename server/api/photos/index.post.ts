import { nanoid } from 'nanoid'
import { photos } from '../../database/schema'
import { useDB } from '../../utils/db'
import { enforceRateLimit, getClientIp, hashIp } from '../../utils/rate-limit'
import { validateImageBuffer } from '../../utils/image-validation'
import { verifyTurnstileToken } from '../../utils/turnstile'
import {
  deletePhotoObjects,
  hasPhotosBucket,
  MAX_D1_BLOB_BYTES,
  putPendingPhotoObjects,
} from '../../utils/r2'
import { recordPhotoHistory } from '../../utils/history'
import {
  createPhotoMetadataSchema,
  MAX_IMAGE_BYTES,
  MAX_THUMB_BYTES,
} from '../../../shared/schemas/photo'

const UPLOAD_RATE_LIMITS = [
  { limit: 5, windowSeconds: 3600, label: 'hora' },
  { limit: 15, windowSeconds: 86400, label: 'día' },
]

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const clientIp = getClientIp(event)
  const ipHash = await hashIp(clientIp, String(config.ipHashSalt || 'locuz-dev'))

  // 1. Verificar rate limit antes de leer archivos grandes
  await enforceRateLimit(event, {
    scope: 'photo-upload',
    identifierHash: ipHash,
    windows: UPLOAD_RATE_LIMITS,
  })

  // 2. Leer multipart/form-data
  const parts = await readMultipartFormData(event)
  if (!parts || parts.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Solicitud vacía',
      message: 'Envía la imagen, la miniatura y los metadatos en formato multipart/form-data.',
    })
  }

  const imagePart = parts.find((p) => p.name === 'image')
  const thumbPart = parts.find((p) => p.name === 'thumb')
  const metadataPart = parts.find((p) => p.name === 'metadata')

  if (!metadataPart?.data) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Metadatos faltantes',
      message: 'Faltan los datos de la fotografía.',
    })
  }

  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(new TextDecoder().decode(metadataPart.data))
  } catch {
    throw createError({
      statusCode: 400,
      statusMessage: 'JSON inválido',
      message: 'Los metadatos enviados no tienen un formato JSON válido.',
    })
  }

  // 3. Validar metadatos con Zod
  const parsed = createPhotoMetadataSchema.safeParse(parsedJson)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Datos inválidos',
      message: 'Revisa los campos del formulario.',
      data: parsed.error.flatten().fieldErrors,
    })
  }

  const meta = parsed.data

  // 4. Verificar token de Cloudflare Turnstile
  await verifyTurnstileToken(event, {
    token: meta.turnstileToken,
    clientIp,
    expectedAction: 'upload_photo',
  })

  // 5. Validar firma binaria (magic bytes) y tamaño de imagen + miniatura
  const imageBytes = imagePart?.data ? new Uint8Array(imagePart.data) : undefined
  const thumbBytes = thumbPart?.data ? new Uint8Array(thumbPart.data) : undefined

  const maxImageBytes = hasPhotosBucket(event) ? MAX_IMAGE_BYTES : MAX_D1_BLOB_BYTES
  const validImage = validateImageBuffer(imageBytes, {
    maxBytes: maxImageBytes,
    fieldLabel: 'imagen principal',
  })
  const validThumb = validateImageBuffer(thumbBytes, {
    maxBytes: MAX_THUMB_BYTES,
    fieldLabel: 'miniatura',
  })

  // 6. Subir ambos archivos a R2 bajo pending/ (no público hasta moderación)
  const id = nanoid(12)
  const createdAt = Math.floor(Date.now() / 1000)

  const { imageKey, thumbKey } = await putPendingPhotoObjects(event, {
    id,
    imageData: imageBytes!,
    imageMime: validImage.mime,
    imageExt: validImage.ext,
    thumbData: thumbBytes!,
    thumbMime: validThumb.mime,
    thumbExt: validThumb.ext,
  })

  // 7. Insertar registro en D1 como 'pending' (con limpieza de R2 si falla)
  const db = useDB(event)
  try {
    await db.insert(photos).values({
      id,
      title: meta.title,
      description: meta.description,
      category: meta.category,
      yearApprox: meta.yearApprox,
      yearEnd: meta.yearEnd,
      datePrecision: meta.datePrecision,
      lat: meta.lat,
      lng: meta.lng,
      locationPrecision: meta.locationPrecision,
      locationNote: meta.locationNote,
      addressHint: meta.addressHint,
      countryCode: meta.countryCode,
      creditName: meta.creditName,
      license: 'Aporte comunitario',
      sourceName: null,
      sourceUrl: null,
      imageKey,
      thumbKey,
      width: meta.width ?? null,
      height: meta.height ?? null,
      status: 'pending',
      rejectionReason: null,
      uploaderIpHash: ipHash,
      createdAt,
      moderatedAt: null,
    })

    await recordPhotoHistory(db, {
      photoId: id,
      eventType: 'submitted',
      summary: 'Fotografía enviada al archivo',
      actorName: meta.creditName,
      newLat: meta.lat,
      newLng: meta.lng,
      createdAt,
    })
  } catch (err) {
    await deletePhotoObjects(event, [imageKey, thumbKey]).catch(() => {})
    throw createError({
      statusCode: 500,
      statusMessage: 'Error al guardar',
      message: 'No pudimos guardar el registro en la base de datos. Inténtalo de nuevo.',
      cause: err,
    })
  }

  setResponseStatus(event, 201)
  return {
    id,
    status: 'pending' as const,
    createdAt,
    message: '¡Gracias! Tu foto se envió correctamente y aparecerá en el mapa al ser aprobada.',
  }
})
