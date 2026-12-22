import type { H3Event } from 'h3'

const SESSION_COOKIE_NAME = 'locuz_admin_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 días

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

async function hmacSign(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload))
  return toBase64Url(new Uint8Array(sig))
}

/**
 * Comparación en tiempo constante usando SHA-256 para evitar filtrar longitud o prefijos.
 */
export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder()
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ])
  const bytesA = new Uint8Array(hashA)
  const bytesB = new Uint8Array(hashB)
  let diff = 0
  for (let i = 0; i < bytesA.length; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0)
  }
  return diff === 0
}

function getSessionSecret(event: H3Event): string {
  const config = useRuntimeConfig(event)
  return String(config.sessionSecret ?? '').trim()
}

export function getConfiguredAdminPassword(event: H3Event): string {
  const config = useRuntimeConfig(event)
  return String(config.adminPassword ?? '').trim()
}

function isLocalHttpRequest(event: H3Event): boolean {
  const host = getHeader(event, 'host') ?? ''
  const proto = getHeader(event, 'x-forwarded-proto') ?? ''
  if (proto === 'https') return false
  return host.startsWith('localhost') || host.startsWith('127.0.0.1')
}

export async function setAdminSessionCookie(event: H3Event): Promise<void> {
  const secret = getSessionSecret(event)
  if (!secret) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Sesión no configurada',
      message: 'Falta NUXT_SESSION_SECRET en la configuración del servidor.',
    })
  }
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  const sig = await hmacSign(secret, `admin:${expiresAt}`)
  const value = `${expiresAt}.${sig}`

  setCookie(event, SESSION_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: !isLocalHttpRequest(event),
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function clearAdminSessionCookie(event: H3Event): void {
  deleteCookie(event, SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: !isLocalHttpRequest(event),
    path: '/',
  })
}

export async function isAdminAuthenticated(event: H3Event): Promise<boolean> {
  const secret = getSessionSecret(event)
  if (!secret) return false

  const raw = getCookie(event, SESSION_COOKIE_NAME)
  if (!raw) return false

  const parts = raw.split('.')
  if (parts.length !== 2) return false
  const [expStr, sig] = parts
  if (!expStr || !sig) return false

  const expiresAt = Number.parseInt(expStr, 10)
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return false
  }

  const expected = await hmacSign(secret, `admin:${expiresAt}`)
  return constantTimeEqual(sig, expected)
}
