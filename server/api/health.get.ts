import { eq, sql } from 'drizzle-orm'
import { photos, reports } from '../database/schema'
import { useDB } from '../utils/db'
import { hasPhotosBucket } from '../utils/r2'

export default defineEventHandler(async (event) => {
  const db = useDB(event)

  const photoCounts = await db
    .select({
      status: photos.status,
      count: sql<number>`count(*)`,
    })
    .from(photos)
    .groupBy(photos.status)

  const [openReports] = await db
    .select({ count: sql<number>`count(*)` })
    .from(reports)
    .where(eq(reports.status, 'open'))

  const byStatus = {
    approved: 0,
    pending: 0,
    rejected: 0,
  }

  for (const row of photoCounts) {
    if (row.status in byStatus) {
      byStatus[row.status] = Number(row.count)
    }
  }

  return {
    ok: true,
    engine: 'sqlite (cloudflare-d1)',
    storage: hasPhotosBucket(event) ? 'r2' : 'd1',
    counts: {
      ...byStatus,
      reportsOpen: Number(openReports?.count ?? 0),
    },
  }
})
