<script setup lang="ts">
import type { AdminPhotoItem } from '~/components/admin/ModerationCard.vue'
import type { PhotoStatus } from '../../../shared/schemas/photo'

useHead({ title: 'Panel de moderación — Locuz' })

type AdminTab = PhotoStatus | 'reports' | 'suggestions'

interface AdminPhotosResponse {
  status: PhotoStatus
  counts: {
    pending: number
    approved: number
    rejected: number
  }
  items: AdminPhotoItem[]
}

const { data: session } = await useFetch<{ authenticated: boolean }>('/api/admin/session')
const isAuthed = Boolean(session.value?.authenticated)
if (!isAuthed) {
  await navigateTo('/admin/login', { replace: true })
}

const activeTab = ref<AdminTab>('pending')
const openReportsCount = ref(0)
const openSuggestionsCount = ref(0)
const reportsTabRef = ref<{ refresh: () => Promise<void> } | null>(null)
const suggestionsTabRef = ref<{ refresh: () => Promise<void> } | null>(null)
const lightbox = ref<{ url: string; title: string } | null>(null)
const toast = ref<{ type: 'ok' | 'err'; text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(type: 'ok' | 'err', text: string) {
  toast.value = { type, text }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 4000)
}

const photoTabStatus = computed<PhotoStatus>(() =>
  activeTab.value === 'reports' || activeTab.value === 'suggestions' ? 'pending' : activeTab.value,
)

const { data, pending, refresh, error } = await useFetch<AdminPhotosResponse>('/api/admin/photos', {
  query: computed(() => ({ status: photoTabStatus.value })),
  immediate: isAuthed,
})

const { data: initialReports } = await useFetch<{ counts: { open: number } }>('/api/admin/reports', {
  query: { status: 'open' },
  immediate: isAuthed,
})

const { data: initialSuggestions } = await useFetch<{ counts: { open: number } }>(
  '/api/admin/suggestions',
  {
    query: { status: 'open' },
    immediate: isAuthed,
  },
)

watch(
  () => initialReports.value?.counts.open,
  (val) => {
    if (typeof val === 'number') openReportsCount.value = val
  },
  { immediate: true },
)

watch(
  () => initialSuggestions.value?.counts.open,
  (val) => {
    if (typeof val === 'number') openSuggestionsCount.value = val
  },
  { immediate: true },
)

watch(error, (err) => {
  if (err?.statusCode === 401) {
    navigateTo('/admin/login', { replace: true })
  }
})

const tabs: Array<{ id: AdminTab; label: string }> = [
  { id: 'pending', label: 'Pendientes' },
  { id: 'approved', label: 'Aprobadas' },
  { id: 'rejected', label: 'Rechazadas' },
  { id: 'suggestions', label: 'Ubicaciones' },
  { id: 'reports', label: 'Reportes' },
]

function tabCount(id: AdminTab): number {
  if (id === 'reports') return openReportsCount.value
  if (id === 'suggestions') return openSuggestionsCount.value
  return data.value?.counts[id] ?? 0
}

async function handleRefresh() {
  await refresh()
  if (activeTab.value === 'reports') {
    await reportsTabRef.value?.refresh()
  } else if (activeTab.value === 'suggestions') {
    await suggestionsTabRef.value?.refresh()
  }
}

async function handleUpdated(message: string) {
  showToast('ok', message)
  await refresh()
}

function handleError(message: string) {
  showToast('err', message)
}

async function handleLogout() {
  await $fetch('/api/admin/logout', { method: 'POST' }).catch(() => {})
  await navigateTo('/admin/login', { replace: true })
}

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div class="min-h-screen bg-[#f2ede2] text-stone-900">
    <!-- Header -->
    <header class="sticky top-0 z-20 border-b border-stone-300 bg-[#faf8f4]/95 backdrop-blur-sm">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div class="flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 22C12 22 19.5 14.8 19.5 9.5C19.5 5.36 16.14 2 12 2C7.86 2 4.5 5.36 4.5 9.5C4.5 14.8 12 22 12 22Z"
              fill="#9a440a"
            />
            <circle cx="12" cy="9.5" r="3.2" fill="#faf8f4" />
          </svg>
          <h1 class="font-serif text-xl font-bold tracking-tight">Locuz · Moderación</h1>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
            @click="handleRefresh"
          >
            Actualizar
          </button>
          <NuxtLink
            to="/"
            class="rounded-xl border border-stone-300 bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-200/70"
          >
            ← Ver mapa
          </NuxtLink>
          <button
            type="button"
            class="rounded-xl bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-100 hover:bg-stone-900"
            @click="handleLogout"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <!-- Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5 rounded-2xl border border-stone-300 bg-[#faf8f4] p-1">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition"
            :class="
              activeTab === tab.id
                ? 'bg-amber-800 text-amber-50 shadow-xs'
                : 'text-stone-700 hover:bg-stone-200/60'
            "
            @click="activeTab = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span
              class="rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums"
              :class="
                activeTab === tab.id
                  ? 'bg-amber-950/35 text-amber-50'
                  : tab.id === 'reports' && tabCount(tab.id) > 0
                    ? 'bg-red-100 text-red-900'
                    : tab.id === 'suggestions' && tabCount(tab.id) > 0
                      ? 'bg-teal-100 text-teal-900'
                      : 'bg-stone-200 text-stone-700'
              "
            >
              {{ tabCount(tab.id) }}
            </span>
          </button>
        </div>
      </div>

      <!-- Pestaña Propuestas de Ubicación -->
      <AdminSuggestionsTab
        v-if="activeTab === 'suggestions'"
        ref="suggestionsTabRef"
        @notify="(p) => showToast(p.type, p.text)"
        @counts-changed="(n) => (openSuggestionsCount = n)"
      />

      <!-- Pestaña Reportes -->
      <AdminReportsTab
        v-else-if="activeTab === 'reports'"
        ref="reportsTabRef"
        @notify="(p) => showToast(p.type, p.text)"
        @counts-changed="(n) => (openReportsCount = n)"
      />

      <!-- Pestañas de Fotos -->
      <template v-else>
        <div v-if="pending && !data" class="space-y-4">
          <div v-for="n in 2" :key="n" class="h-56 animate-pulse rounded-2xl bg-stone-200/80" />
        </div>

        <div
          v-else-if="!data || data.items.length === 0"
          class="rounded-2xl border border-dashed border-stone-300 bg-[#faf8f4] px-6 py-14 text-center"
        >
          <p class="font-serif text-lg font-semibold text-stone-800">
            No hay fotos en esta sección
          </p>
          <p class="mt-1 text-xs text-stone-500">
            {{
              activeTab === 'pending'
                ? '¡Cola limpia! Todas las fotografías han sido revisadas.'
                : 'Cuando haya registros en este estado aparecerán aquí.'
            }}
          </p>
        </div>

        <div v-else class="space-y-4">
          <AdminModerationCard
            v-for="item in data.items"
            :key="item.id"
            :item="item"
            @updated="handleUpdated"
            @error="handleError"
            @preview="(p) => (lightbox = p)"
          />
        </div>
      </template>
    </main>

    <!-- Lightbox -->
    <div
      v-if="lightbox"
      class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/92 p-4"
      @click.self="lightbox = null"
    >
      <button
        type="button"
        class="absolute top-4 right-4 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-semibold text-white hover:bg-white/25"
        @click="lightbox = null"
      >
        Cerrar ✕
      </button>
      <div class="flex max-w-5xl flex-col items-center gap-3">
        <img
          :src="lightbox.url"
          :alt="lightbox.title"
          class="max-h-[82vh] w-auto rounded-xl border border-white/15 shadow-2xl"
        />
        <p class="font-serif text-center text-base text-white/90">{{ lightbox.title }}</p>
      </div>
    </div>

    <!-- Toast -->
    <div
      v-if="toast"
      class="fixed bottom-5 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-full px-4 py-2 text-xs font-semibold shadow-xl"
      :class="toast.type === 'ok' ? 'bg-stone-900 text-amber-50' : 'bg-red-700 text-white'"
    >
      {{ toast.text }}
    </div>
  </div>
</template>
