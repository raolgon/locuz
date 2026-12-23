import { drizzle } from 'drizzle-orm/d1'
import type { H3Event } from 'h3'
import * as schema from '../database/schema'

interface CloudflareContextEnv {
  DB?: D1Database
  PHOTOS_BUCKET?: R2Bucket
  RATE_LIMIT_KV?: KVNamespace
}

export function getCloudflareEnv(event: H3Event): CloudflareContextEnv {
  const cf = (event.context as { cloudflare?: { env?: CloudflareContextEnv } }).cloudflare
  return cf?.env ?? {}
}

export function getD1(event: H3Event): D1Database {
  const env = getCloudflareEnv(event)
  if (!env.DB) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Binding D1 "DB" no disponible',
      message:
        'No se encontró el binding DB en event.context.cloudflare.env. Verifica wrangler.jsonc y ejecuta la app con `npm run dev` o `npm run preview`.',
    })
  }
  return env.DB
}

export function useDB(event: H3Event) {
  return drizzle(getD1(event), { schema })
}
