export interface ValidatedImage {
  mime: 'image/webp' | 'image/jpeg' | 'image/png'
  ext: 'webp' | 'jpg' | 'png'
}

export function detectImageType(bytes: Uint8Array): ValidatedImage | null {
  if (bytes.length < 12) return null

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' }
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' }
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' }
  }

  return null
}

export function validateImageBuffer(
  data: Uint8Array | undefined,
  options: { maxBytes: number; fieldLabel: string },
): ValidatedImage {
  if (!data || data.byteLength === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Imagen faltante',
      message: `Falta el archivo de ${options.fieldLabel}.`,
    })
  }

  if (data.byteLength > options.maxBytes) {
    const maxKb = Math.round(options.maxBytes / 1024)
    throw createError({
      statusCode: 400,
      statusMessage: 'Archivo demasiado grande',
      message: `La ${options.fieldLabel} supera el tamaño máximo permitido (${maxKb} KB).`,
    })
  }

  const detected = detectImageType(data)
  if (!detected) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Formato no soportado',
      message: `La ${options.fieldLabel} debe ser una imagen válida en formato WebP, JPEG o PNG.`,
    })
  }

  return detected
}
