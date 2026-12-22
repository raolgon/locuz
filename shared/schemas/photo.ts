import { z } from 'zod'
import { MAP_CONFIG } from '../config/map'

export const PHOTO_CATEGORIES = [
  'edificio',
  'negocio',
  'calle',
  'parque',
  'transporte',
  'evento',
  'otro',
] as const

export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number]

export const PHOTO_CATEGORY_LABELS: Record<PhotoCategory, string> = {
  edificio: 'Edificio',
  negocio: 'Negocio',
  calle: 'Calle o avenida',
  parque: 'Parque o plaza',
  transporte: 'Transporte',
  evento: 'Evento',
  otro: 'Otro',
}

export const DATE_PRECISIONS = ['exact', 'year', 'decade', 'approximate'] as const
export type DatePrecision = (typeof DATE_PRECISIONS)[number]

export const DATE_PRECISION_LABELS: Record<DatePrecision, string> = {
  exact: 'Año exacto',
  year: 'Año',
  decade: 'Década',
  approximate: 'Aproximado',
}

export const LOCATION_PRECISIONS = ['exact', 'approximate', 'speculative'] as const
export type LocationPrecision = (typeof LOCATION_PRECISIONS)[number]

export const LOCATION_PRECISION_LABELS: Record<LocationPrecision, string> = {
  exact: 'Ubicación verificada',
  approximate: 'Ubicación aproximada',
  speculative: 'Ubicación especulativa',
}

export const PHOTO_STATUSES = ['pending', 'approved', 'rejected'] as const
export type PhotoStatus = (typeof PHOTO_STATUSES)[number]

export const REPORT_REASONS = [
  'privacidad',
  'derechos',
  'ubicacion',
  'inapropiado',
  'otro',
] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  privacidad: 'Privacidad (caras o datos visibles)',
  derechos: 'Derechos de autor',
  ubicacion: 'Ubicación incorrecta',
  inapropiado: 'Contenido inapropiado o spam',
  otro: 'Otro motivo',
}

export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: 'Abiertos',
  resolved: 'Resueltos',
  dismissed: 'Descartados',
}

export const SUGGESTION_STATUSES = ['open', 'applied', 'dismissed'] as const
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number]

export const SUGGESTION_STATUS_LABELS: Record<SuggestionStatus, string> = {
  open: 'Abiertas',
  applied: 'Aplicadas',
  dismissed: 'Descartadas',
}

export const PHOTO_HISTORY_EVENT_TYPES = [
  'submitted',
  'approved',
  'location_moved',
  'metadata_edited',
] as const
export type PhotoHistoryEventType = (typeof PHOTO_HISTORY_EVENT_TYPES)[number]

export interface PhotoHistoryEntry {
  id: string
  photoId: string
  eventType: PhotoHistoryEventType
  summary: string
  details: string | null
  actorName: string | null
  prevLat: number | null
  prevLng: number | null
  newLat: number | null
  newLng: number | null
  votesCount: number | null
  createdAt: number
}

export const photosQuerySchema = z.object({
  bbox: z
    .string()
    .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)
    .optional(),
  yearFrom: z.coerce.number().int().min(MAP_CONFIG.minYear).max(MAP_CONFIG.maxYear).optional(),
  yearTo: z.coerce.number().int().min(MAP_CONFIG.minYear).max(MAP_CONFIG.maxYear).optional(),
  category: z.enum(PHOTO_CATEGORIES).optional(),
})

export const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024 // 15 MB antes de comprimir en cliente
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB imagen procesada
export const MAX_THUMB_BYTES = 200 * 1024 // 200 KB miniatura
export const MAX_IMAGE_DIMENSION = 1600
export const MAX_THUMB_DIMENSION = 400

export const createPhotoMetadataSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Escribe un título de al menos 3 caracteres')
      .max(100, 'El título no puede superar 100 caracteres'),
    description: z
      .string()
      .trim()
      .max(1000, 'La historia no puede superar 1000 caracteres')
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    category: z.enum(PHOTO_CATEGORIES),
    yearApprox: z.coerce
      .number()
      .int('El año debe ser un número entero')
      .min(MAP_CONFIG.minYear, `El año mínimo es ${MAP_CONFIG.minYear}`)
      .max(MAP_CONFIG.maxYear, `El año máximo es ${MAP_CONFIG.maxYear}`),
    yearEnd: z.coerce
      .number()
      .int()
      .min(MAP_CONFIG.minYear)
      .max(MAP_CONFIG.maxYear)
      .nullable()
      .optional()
      .transform((v) => (typeof v === 'number' && !Number.isNaN(v) ? v : null)),
    datePrecision: z.enum(DATE_PRECISIONS).default('year'),
    lat: z.coerce
      .number()
      .min(MAP_CONFIG.worldBounds[1], 'Latitud fuera de rango')
      .max(MAP_CONFIG.worldBounds[3], 'Latitud fuera de rango'),
    lng: z.coerce
      .number()
      .min(MAP_CONFIG.worldBounds[0], 'Longitud fuera de rango')
      .max(MAP_CONFIG.worldBounds[2], 'Longitud fuera de rango'),
    locationPrecision: z.enum(LOCATION_PRECISIONS).default('approximate'),
    locationNote: z
      .string()
      .trim()
      .max(400, 'La nota de ubicación no puede superar 400 caracteres')
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    addressHint: z
      .string()
      .trim()
      .max(140, 'La referencia no puede superar 140 caracteres')
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Código de país ISO-2 inválido')
      .nullable()
      .optional()
      .transform((v) => (v && v.length === 2 ? v : null)),
    creditName: z
      .string()
      .trim()
      .max(60, 'El crédito no puede superar 60 caracteres')
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    width: z.coerce.number().int().min(1).max(MAX_IMAGE_DIMENSION).optional().nullable(),
    height: z.coerce.number().int().min(1).max(MAX_IMAGE_DIMENSION).optional().nullable(),
    turnstileToken: z.string().max(2048).optional().default(''),
  })
  .refine((data) => !data.yearEnd || data.yearEnd >= data.yearApprox, {
    message: 'El año final no puede ser menor al año inicial',
    path: ['yearEnd'],
  })

export type CreatePhotoMetadata = z.infer<typeof createPhotoMetadataSchema>

export const adminUpdatePhotoSchema = z.object({
  action: z.enum(['approve', 'reject', 'save']).optional().default('save'),
  rejectionReason: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  title: z.string().trim().min(3).max(100).optional(),
  description: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  category: z.enum(PHOTO_CATEGORIES).optional(),
  yearApprox: z.coerce.number().int().min(MAP_CONFIG.minYear).max(MAP_CONFIG.maxYear).optional(),
  datePrecision: z.enum(DATE_PRECISIONS).optional(),
  addressHint: z
    .string()
    .trim()
    .max(140)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .nullable()
    .optional()
    .transform((v) => (v && v.length === 2 ? v : null)),
  creditName: z
    .string()
    .trim()
    .max(60)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  lat: z.coerce.number().min(MAP_CONFIG.worldBounds[1]).max(MAP_CONFIG.worldBounds[3]).optional(),
  lng: z.coerce.number().min(MAP_CONFIG.worldBounds[0]).max(MAP_CONFIG.worldBounds[2]).optional(),
  locationPrecision: z.enum(LOCATION_PRECISIONS).optional(),
  locationNote: z
    .string()
    .trim()
    .max(400)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
})

export const createReportSchema = z.object({
  photoId: z.string().trim().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
  details: z
    .string()
    .trim()
    .max(500, 'El detalle no puede superar 500 caracteres')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
})

export const adminUpdateReportSchema = z.object({
  status: z.enum(REPORT_STATUSES),
})

export const createLocationSuggestionSchema = z.object({
  proposedLat: z.coerce
    .number()
    .min(MAP_CONFIG.worldBounds[1], 'Latitud fuera de rango')
    .max(MAP_CONFIG.worldBounds[3], 'Latitud fuera de rango'),
  proposedLng: z.coerce
    .number()
    .min(MAP_CONFIG.worldBounds[0], 'Longitud fuera de rango')
    .max(MAP_CONFIG.worldBounds[2], 'Longitud fuera de rango'),
  reason: z
    .string()
    .trim()
    .min(8, 'Explica brevemente por qué crees que fue tomada ahí (mín. 8 caracteres)')
    .max(400, 'La explicación no puede superar 400 caracteres'),
  proposedAddressHint: z
    .string()
    .trim()
    .max(140, 'La referencia no puede superar 140 caracteres')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  proposerName: z
    .string()
    .trim()
    .max(60, 'El nombre no puede superar 60 caracteres')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
})

export const adminUpdateSuggestionSchema = z.object({
  action: z.enum(['apply', 'dismiss', 'reopen']),
  nextLocationPrecision: z.enum(LOCATION_PRECISIONS).optional(),
})

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

export interface LocalPendingUpload {
  id: string
  title: string
  yearApprox: number
  category: PhotoCategory
  lat: number
  lng: number
  thumbDataUrl: string
  createdAt: number
  status?: PhotoStatus
}

export function getEraColor(year: number): string {
  if (year <= 1900) return '#3d2818'
  if (year <= 1959) return '#8f2d1f'
  return '#a56822'
}

export function formatPhotoYear(
  yearApprox: number,
  yearEnd?: number | null,
  precision: DatePrecision = 'year',
): string {
  if (precision === 'decade') {
    const decade = Math.floor(yearApprox / 10) * 10
    return `Década de ${decade}`
  }
  if (yearEnd && yearEnd !== yearApprox) {
    return `${yearApprox}–${yearEnd}`
  }
  if (precision === 'approximate') {
    return `c. ${yearApprox}`
  }
  return String(yearApprox)
}
