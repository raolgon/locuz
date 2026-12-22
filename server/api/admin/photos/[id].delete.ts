import { eq } from 'drizzle-orm'
import { photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { deletePhotoObjects } from '../../../utils/r2'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const db = useDB(event)
  const [existing] = await db.select().from(photos).where(eq(photos.id, id)).limit(1)
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Foto no encontrada' })
  }

  await deletePhotoObjects(event, [existing.imageKey, existing.thumbKey])
  await db.delete(photos).where(eq(photos.id, id))

  return { ok: true, id }
})
