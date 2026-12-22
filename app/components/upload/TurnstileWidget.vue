<script setup lang="ts">
interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      action?: string
      theme?: 'light' | 'dark' | 'auto'
      callback: (token: string) => void
      'expired-callback'?: () => void
      'error-callback'?: () => void
    },
  ) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const props = withDefaults(
  defineProps<{
    action?: string
  }>(),
  { action: 'upload_photo' },
)

const emit = defineEmits<{
  token: [value: string]
}>()

const config = useRuntimeConfig()
const skipVerify = computed(
  () =>
    config.public.turnstileSkipVerify === true ||
    String(config.public.turnstileSkipVerify) === 'true',
)
const siteKey = computed(() => String(config.public.turnstileSiteKey ?? ''))

const containerRef = ref<HTMLElement | null>(null)
const status = ref<'loading' | 'ready' | 'verified' | 'error'>('loading')
let widgetId: string | null = null

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) {
      resolve()
      return
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]',
    )
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Script load failed')), {
        once: true,
      })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Script load failed'))
    document.head.appendChild(script)
  })
}

async function mountWidget() {
  if (skipVerify.value) {
    status.value = 'verified'
    emit('token', 'local-dev-skip')
    return
  }
  if (!siteKey.value || !containerRef.value) {
    status.value = 'error'
    return
  }

  status.value = 'loading'
  try {
    await loadScript()
    if (!window.turnstile || !containerRef.value) {
      status.value = 'error'
      return
    }
    if (widgetId) {
      window.turnstile.remove(widgetId)
      widgetId = null
    }
    widgetId = window.turnstile.render(containerRef.value, {
      sitekey: siteKey.value,
      action: props.action,
      theme: 'light',
      callback: (tok: string) => {
        status.value = 'verified'
        emit('token', tok)
      },
      'expired-callback': () => {
        status.value = 'ready'
        emit('token', '')
      },
      'error-callback': () => {
        status.value = 'error'
        emit('token', '')
      },
    })
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}

function reset() {
  if (skipVerify.value) {
    emit('token', 'local-dev-skip')
    return
  }
  emit('token', '')
  if (widgetId && window.turnstile) {
    window.turnstile.reset(widgetId)
    status.value = 'ready'
  } else {
    mountWidget()
  }
}

defineExpose({ reset })

onMounted(() => {
  mountWidget()
})

onBeforeUnmount(() => {
  if (widgetId && window.turnstile) {
    window.turnstile.remove(widgetId)
    widgetId = null
  }
})
</script>

<template>
  <div>
    <div
      v-if="skipVerify"
      class="flex items-center justify-between rounded-xl border border-stone-300 bg-stone-100 px-3.5 py-2 text-xs text-stone-700"
    >
      <span class="flex items-center gap-2 font-medium">
        <span class="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-bold text-white">✓</span>
        Modo local sin verificación Turnstile
      </span>
      <span class="text-stone-500">NUXT_TURNSTILE_SKIP_VERIFY</span>
    </div>

    <div v-else class="space-y-1.5">
      <div ref="containerRef" class="min-h-[65px]" />
      <div
        v-if="status === 'error'"
        class="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
      >
        <span>No se pudo cargar la verificación anti-bot (revisa tu conexión).</span>
        <button
          type="button"
          class="font-semibold underline hover:no-underline"
          @click="mountWidget"
        >
          Reintentar
        </button>
      </div>
    </div>
  </div>
</template>
