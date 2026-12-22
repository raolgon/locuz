import type { H3Event } from 'h3'
import { getCloudflareEnv } from './db'

export interface RateLimitWindow {
  limit: number
  windowSeconds: number
  label: string
}

interface MemoryBucket {
  count: number
  expiresAt: number
}

const memoryStore = new Map<string, MemoryBucket>()

export function getClientIp(event: H3Event): string {
  const cfIp = getHeader(event, 'cf-connecting-ip')
  if (cfIp && cfIp.trim().length > 0) {
    return cfIp.trim()
  }
  const forwarded = getHeader(event, 'x-forwarded-for')
  if (forwarded && forwarded.trim().length > 0) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return event.node?.req?.socket?.remoteAddress || '127.0.0.1'
}

export async function hashIp(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${ip}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  const bytes = new Uint8Array(digest)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function enforceRateLimit(
  event: H3Event,
  options: {
    scope: string
    identifierHash: string
    windows: RateLimitWindow[]
  },
): Promise<void> {
  const { RATE_LIMIT_KV } = getCloudflareEnv(event)
  const nowSec = Math.floor(Date.now() / 1000)

  for (const win of options.windows) {
    const bucket = Math.floor(nowSec / win.windowSeconds)
    const resetAt = (bucket + 1) * win.windowSeconds
    const retryAfter = Math.max(1, resetAt - nowSec)
    const key = `rl:${options.scope}:${win.windowSeconds}:${bucket}:${options.identifierHash}`

    let current = 0
    if (RATE_LIMIT_KV) {
      const raw = await RATE_LIMIT_KV.get(key)
      current = raw ? Number.parseInt(raw, 10) || 0 : 0
    } else {
      const entry = memoryStore.get(key)
      if (entry && entry.expiresAt > nowSec) {
        current = entry.count
      } else if (entry) {
        memoryStore.delete(key)
      }
    }

    if (current >= win.limit) {
      setHeader(event, 'Retry-After', retryAfter)
      throw createError({
        statusCode: 429,
        statusMessage: 'Demasiadas solicitudes',
        message: `Has alcanzado el límite de ${win.limit} envíos por ${win.label}. Intenta de nuevo en unos minutos.`,
      })
    }

    const next = current + 1
    if (RATE_LIMIT_KV) {
      await RATE_LIMIT_KV.put(key, String(next), {
        expirationTtl: Math.max(60, win.windowSeconds + 60),
      })
    } else {
      memoryStore.set(key, { count: next, expiresAt: resetAt })
    }
  }
}
