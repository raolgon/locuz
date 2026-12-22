import type { H3Event } from 'h3'

// Clave secreta de prueba oficial de Cloudflare Turnstile (siempre pasa)
const CF_ALWAYS_PASS_TEST_SECRET = '1x0000000000000000000000000000000AA'

interface TurnstileVerifyResponse {
  success: boolean
  action?: string
  hostname?: string
  'error-codes'?: string[]
}

export async function verifyTurnstileToken(
  event: H3Event,
  options: {
    token: string
    clientIp: string
    expectedAction: string
  },
): Promise<void> {
  const config = useRuntimeConfig(event)
  const skipVerify =
    config.turnstileSkipVerify === true || String(config.turnstileSkipVerify) === 'true'

  if (skipVerify) {
    return
  }

  const secret = String(config.turnstileSecretKey ?? '').trim()
  const expectedHostnames = new Set(
    String(config.turnstileHostnames ?? '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean),
  )

  if (
    typeof options.token !== 'string' ||
    options.token.length === 0 ||
    options.token.length > 2048 ||
    secret.length === 0 ||
    expectedHostnames.size === 0
  ) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Verificación fallida',
      message: 'Completa la verificación anti-bot e inténtalo de nuevo.',
    })
  }

  let result: TurnstileVerifyResponse
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret,
        response: options.token,
        remoteip: options.clientIp,
      }),
    })
    if (!response.ok) {
      throw new Error(`siteverify returned ${response.status}`)
    }
    result = (await response.json()) as TurnstileVerifyResponse
  } catch {
    throw createError({
      statusCode: 403,
      statusMessage: 'Error de verificación',
      message: 'No pudimos validar la verificación anti-bot. Inténtalo nuevamente.',
    })
  }

  const isOfficialTestSecret = secret === CF_ALWAYS_PASS_TEST_SECRET
  if (!result.success) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Verificación rechazada',
      message: 'La verificación anti-bot expiró o no es válida. Vuelve a intentarlo.',
    })
  }

  if (
    !isOfficialTestSecret &&
    (result.action !== options.expectedAction ||
      !result.hostname ||
      !expectedHostnames.has(result.hostname))
  ) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Verificación inválida',
      message: 'La verificación anti-bot no coincide con el origen esperado.',
    })
  }
}
