import { blob, index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type {
  DatePrecision,
  LocationPrecision,
  PhotoCategory,
  PhotoHistoryEventType,
  PhotoStatus,
  ReportReason,
  ReportStatus,
  SuggestionStatus,
} from '../../shared/schemas/photo'

export const photos = sqliteTable(
  'photos',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    description: text('description'),
    category: text('category').$type<PhotoCategory>().notNull(),
    yearApprox: integer('year_approx').notNull(),
    yearEnd: integer('year_end'),
    datePrecision: text('date_precision').$type<DatePrecision>().notNull().default('year'),
    lat: real('lat').notNull(),
    lng: real('lng').notNull(),
    locationPrecision: text('location_precision')
      .$type<LocationPrecision>()
      .notNull()
      .default('exact'),
    locationNote: text('location_note'),
    addressHint: text('address_hint'),
    countryCode: text('country_code'),
    creditName: text('credit_name'),
    license: text('license'),
    sourceName: text('source_name'),
    sourceUrl: text('source_url'),
    imageKey: text('image_key').notNull(),
    thumbKey: text('thumb_key').notNull(),
    width: integer('width'),
    height: integer('height'),
    status: text('status').$type<PhotoStatus>().notNull().default('pending'),
    rejectionReason: text('rejection_reason'),
    uploaderIpHash: text('uploader_ip_hash'),
    createdAt: integer('created_at').notNull(),
    moderatedAt: integer('moderated_at'),
  },
  (table) => [
    index('idx_photos_status_coords').on(table.status, table.lat, table.lng),
    index('idx_photos_status_year').on(table.status, table.yearApprox),
    index('idx_photos_status_category').on(table.status, table.category),
    index('idx_photos_status_country').on(table.status, table.countryCode),
  ],
)

export const reports = sqliteTable(
  'reports',
  {
    id: text('id').primaryKey(),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    reason: text('reason').$type<ReportReason>().notNull(),
    details: text('details'),
    reporterIpHash: text('reporter_ip_hash'),
    status: text('status').$type<ReportStatus>().notNull().default('open'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_reports_status').on(table.status),
    index('idx_reports_photo_id').on(table.photoId),
  ],
)

export const locationSuggestions = sqliteTable(
  'location_suggestions',
  {
    id: text('id').primaryKey(),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    proposedLat: real('proposed_lat').notNull(),
    proposedLng: real('proposed_lng').notNull(),
    reason: text('reason').notNull(),
    proposedAddressHint: text('proposed_address_hint'),
    proposerName: text('proposer_name'),
    proposerIpHash: text('proposer_ip_hash'),
    votesCount: integer('votes_count').notNull().default(1),
    status: text('status').$type<SuggestionStatus>().notNull().default('open'),
    createdAt: integer('created_at').notNull(),
    resolvedAt: integer('resolved_at'),
  },
  (table) => [
    index('idx_loc_sugg_photo_status').on(table.photoId, table.status),
    index('idx_loc_sugg_status_votes').on(table.status, table.votesCount),
  ],
)

export const locationSuggestionVotes = sqliteTable(
  'location_suggestion_votes',
  {
    suggestionId: text('suggestion_id')
      .notNull()
      .references(() => locationSuggestions.id, { onDelete: 'cascade' }),
    voterIpHash: text('voter_ip_hash').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.suggestionId, table.voterIpHash] })],
)

export const photoHistory = sqliteTable(
  'photo_history',
  {
    id: text('id').primaryKey(),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    eventType: text('event_type').$type<PhotoHistoryEventType>().notNull(),
    summary: text('summary').notNull(),
    details: text('details'),
    actorName: text('actor_name'),
    prevLat: real('prev_lat'),
    prevLng: real('prev_lng'),
    newLat: real('new_lat'),
    newLng: real('new_lng'),
    votesCount: integer('votes_count'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_photo_history_photo_created').on(table.photoId, table.createdAt)],
)

export const photoBlobs = sqliteTable('photo_blobs', {
  key: text('key').primaryKey(),
  mimeType: text('mime_type').notNull(),
  data: blob('data', { mode: 'buffer' }).notNull(),
  createdAt: integer('created_at').notNull(),
})

export type Photo = typeof photos.$inferSelect
export type NewPhoto = typeof photos.$inferInsert
export type Report = typeof reports.$inferSelect
export type NewReport = typeof reports.$inferInsert
export type LocationSuggestion = typeof locationSuggestions.$inferSelect
export type NewLocationSuggestion = typeof locationSuggestions.$inferInsert
export type PhotoHistoryRow = typeof photoHistory.$inferSelect
