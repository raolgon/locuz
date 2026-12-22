import { desc, eq, sql } from 'drizzle-orm'
import { locationSuggestions, photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { resolveAdminMediaUrl } from '../../../utils/media'
import { SUGGESTION_STATUSES, type SuggestionStatus } from '../../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const rawStatus = String(getQuery(event).status ?? 'open')
  const status: SuggestionStatus = (SUGGESTION_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as SuggestionStatus)
    : 'open'

  const db = useDB(event)

  const rows = await db
    .select({
      id: locationSuggestions.id,
      photoId: locationSuggestions.photoId,
      proposedLat: locationSuggestions.proposedLat,
      proposedLng: locationSuggestions.proposedLng,
      reason: locationSuggestions.reason,
      proposedAddressHint: locationSuggestions.proposedAddressHint,
      proposerName: locationSuggestions.proposerName,
      votesCount: locationSuggestions.votesCount,
      status: locationSuggestions.status,
      createdAt: locationSuggestions.createdAt,
      resolvedAt: locationSuggestions.resolvedAt,
      photoTitle: photos.title,
      photoYear: photos.yearApprox,
      photoLat: photos.lat,
      photoLng: photos.lng,
      photoLocationPrecision: photos.locationPrecision,
      photoAddressHint: photos.addressHint,
      photoThumbKey: photos.thumbKey,
    })
    .from(locationSuggestions)
    .innerJoin(photos, eq(locationSuggestions.photoId, photos.id))
    .where(eq(locationSuggestions.status, status))
    .orderBy(desc(locationSuggestions.votesCount), desc(locationSuggestions.createdAt))
    .limit(100)

  const countRows = await db
    .select({
      status: locationSuggestions.status,
      count: sql<number>`count(*)`,
    })
    .from(locationSuggestions)
    .groupBy(locationSuggestions.status)

  const counts = {
    open: 0,
    applied: 0,
    dismissed: 0,
  }
  for (const row of countRows) {
    if (row.status in counts) {
      counts[row.status] = Number(row.count)
    }
  }

  return {
    status,
    counts,
    items: rows.map((row) => ({
      ...row,
      photoThumbUrl: resolveAdminMediaUrl(row.photoThumbKey),
    })),
  }
})
