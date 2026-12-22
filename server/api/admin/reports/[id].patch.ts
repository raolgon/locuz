import { eq } from 'drizzle-orm'
import { reports } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { adminUpdateReportSchema } from '../../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const body = await readBody(event).catch(() => null)
  const parsed = adminUpdateReportSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Estado inválido',
      message: 'El estado del reporte debe ser open, resolved o dismissed.',
    })
  }

  const db = useDB(event)
  const [existing] = await db.select({ id: reports.id }).from(reports).where(eq(reports.id, id)).limit(1)
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Reporte no encontrado' })
  }

  await db.update(reports).set({ status: parsed.data.status }).where(eq(reports.id, id))

  return { ok: true, id, status: parsed.data.status }
})
