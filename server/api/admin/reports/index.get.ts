import { desc, eq, sql } from 'drizzle-orm'
import { photos, reports } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { resolveAdminMediaUrl } from '../../../utils/media'
import { REPORT_STATUSES, type ReportStatus } from '../../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const rawStatus = String(getQuery(event).status ?? 'open')
  const status: ReportStatus = (REPORT_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as ReportStatus)
    : 'open'

  const db = useDB(event)

  const rows = await db
    .select({
      id: reports.id,
      photoId: reports.photoId,
      reason: reports.reason,
      details: reports.details,
      status: reports.status,
      createdAt: reports.createdAt,
      photoTitle: photos.title,
      photoYear: photos.yearApprox,
      photoStatus: photos.status,
      photoThumbKey: photos.thumbKey,
      photoAddressHint: photos.addressHint,
    })
    .from(reports)
    .innerJoin(photos, eq(reports.photoId, photos.id))
    .where(eq(reports.status, status))
    .orderBy(desc(reports.createdAt))
    .limit(100)

  const countRows = await db
    .select({
      status: reports.status,
      count: sql<number>`count(*)`,
    })
    .from(reports)
    .groupBy(reports.status)

  const counts = {
    open: 0,
    resolved: 0,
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
