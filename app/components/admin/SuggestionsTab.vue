<script setup lang="ts">
import {
  LOCATION_PRECISION_LABELS,
  SUGGESTION_STATUSES,
  SUGGESTION_STATUS_LABELS,
  formatDistance,
  haversineMeters,
  type LocationPrecision,
  type SuggestionStatus,
} from '../../../shared/schemas/photo'

export interface AdminSuggestionItem {
  id: string
  photoId: string
  proposedLat: number
  proposedLng: number
  reason: string
  proposedAddressHint: string | null
  proposerName: string | null
  votesCount: number
  status: SuggestionStatus
  createdAt: number
  resolvedAt: number | null
  photoTitle: string
  photoYear: number
  photoLat: number
  photoLng: number
  photoLocationPrecision: LocationPrecision
  photoAddressHint: string | null
  photoThumbUrl: string
}

interface AdminSuggestionsResponse {
  status: SuggestionStatus
  counts: Record<SuggestionStatus, number>
  items: AdminSuggestionItem[]
}

const emit = defineEmits<{
  notify: [payload: { type: 'ok' | 'err'; text: string }]
  countsChanged: [openCount: number]
}>()

const filterStatus = ref<SuggestionStatus>('open')
const busyId = ref<string | null>(null)
const openMapId = ref<string | null>(null)
const nextPrecisionMap = reactive<Record<string, LocationPrecision>>({})

const { data, pending, refresh } = await useFetch<AdminSuggestionsResponse>(
  '/api/admin/suggestions',
  {
    query: computed(() => ({ status: filterStatus.value })),
  },
)

watch(
  () => data.value?.counts.open,
  (openCount) => {
    if (typeof openCount === 'number') {
      emit('countsChanged', openCount)
    }
  },
  { immediate: true },
)

function getNextPrecision(id: string): LocationPrecision {
  return nextPrecisionMap[id] ?? 'exact'
}

async function handleAction(
  item: AdminSuggestionItem,
  action: 'apply' | 'dismiss' | 'reopen',
) {
  if (busyId.value) return
  busyId.value = item.id
  try {
    await $fetch(`/api/admin/suggestions/${item.id}`, {
      method: 'PATCH',
      body: {
        action,
        ...(action === 'apply' ? { nextLocationPrecision: getNextPrecision(item.id) } : {}),
      },
    })
    emit('notify', {
      type: 'ok',
      text:
        action === 'apply'
          ? `Ubicación actualizada en "${item.photoTitle}".`
          : action === 'dismiss'
            ? 'Propuesta descartada.'
            : 'Propuesta reabierta.',
    })
    await refresh()
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string } }
    emit('notify', {
      type: 'err',
      text: fetchErr?.data?.message ?? 'No se pudo procesar la propuesta.',
    })
  } finally {
    busyId.value = null
  }
}

function distanceText(item: AdminSuggestionItem): string {
  return formatDistance(
    haversineMeters(item.photoLat, item.photoLng, item.proposedLat, item.proposedLng),
  )
}

function formatDate(unix: number) {
  return new Date(unix * 1000).toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

defineExpose({ refresh })
</script>

<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        v-for="st in SUGGESTION_STATUSES"
        :key="st"
        type="button"
        class="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition"
        :class="
          filterStatus === st
            ? 'border-amber-800 bg-amber-800 text-amber-50'
            : 'border-stone-300 bg-[#faf8f4] text-stone-700 hover:bg-stone-200/60'
        "
        @click="filterStatus = st"
      >
        <span>{{ SUGGESTION_STATUS_LABELS[st] }}</span>
        <span class="tabular-nums opacity-80">({{ data?.counts[st] ?? 0 }})</span>
      </button>
    </div>

    <div v-if="pending && !data" class="space-y-3">
      <div v-for="n in 2" :key="n" class="h-40 animate-pulse rounded-2xl bg-stone-200/80" />
    </div>

    <div
      v-else-if="!data || data.items.length === 0"
      class="rounded-2xl border border-dashed border-stone-300 bg-[#faf8f4] px-6 py-12 text-center"
    >
      <p class="font-serif text-lg font-semibold text-stone-800">
        No hay propuestas de ubicación en esta vista
      </p>
      <p class="mt-1 text-xs text-stone-500">
        Cuando la comunidad proponga y vote mover un marcador aparecerá aquí ordenado por votos.
      </p>
    </div>

    <div v-else class="space-y-3">
      <article
        v-for="item in data.items"
        :key="item.id"
        class="space-y-3 rounded-2xl border border-stone-300 bg-[#faf8f4] p-4 shadow-sm"
      >
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
          <img
            v-if="item.photoThumbUrl"
            :src="item.photoThumbUrl"
            :alt="item.photoTitle"
            class="h-24 w-36 shrink-0 rounded-xl border border-stone-300 bg-stone-200 object-cover"
          />

          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-900 tabular-nums">
                  ▲ {{ item.votesCount }} {{ item.votesCount === 1 ? 'voto' : 'votos' }}
                </span>
                <span class="rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700 tabular-nums">
                  Movimiento: {{ distanceText(item) }}
                </span>
                <span class="text-xs text-stone-500">{{ formatDate(item.createdAt) }}</span>
              </div>
              <NuxtLink
                :to="`/?foto=${item.photoId}`"
                class="text-xs font-semibold text-amber-800 hover:underline"
              >
                Ver foto en mapa ↗
              </NuxtLink>
            </div>

            <div>
              <h3 class="font-serif text-lg font-bold text-stone-900">
                {{ item.photoTitle }}
                <span class="font-sans text-xs font-normal text-stone-500">
                  ({{ item.photoYear }} · {{ LOCATION_PRECISION_LABELS[item.photoLocationPrecision] }})
                </span>
              </h3>
              <p class="text-xs text-stone-500">
                Propuesto por <strong class="text-stone-700">{{ item.proposerName || 'Anónimo' }}</strong>
                <span v-if="item.proposedAddressHint"> · {{ item.proposedAddressHint }}</span>
              </p>
            </div>

            <p class="rounded-xl border border-stone-200 bg-stone-100 px-3 py-2 text-xs leading-relaxed text-stone-800">
              “{{ item.reason }}”
            </p>

            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-stone-500 tabular-nums">
              <span>
                Actual: {{ item.photoLat.toFixed(5) }}, {{ item.photoLng.toFixed(5) }}
                → Propuesta: <strong class="text-teal-900">{{ item.proposedLat.toFixed(5) }}, {{ item.proposedLng.toFixed(5) }}</strong>
              </span>
              <button
                type="button"
                class="font-sans text-xs font-semibold text-teal-800 hover:underline"
                @click="openMapId = openMapId === item.id ? null : item.id"
              >
                {{ openMapId === item.id ? 'Ocultar comparador' : 'Comparar en minimapa' }}
              </button>
            </div>
          </div>
        </div>

        <ClientOnly v-if="openMapId === item.id">
          <AdminMiniLocationMap
            :lat="item.photoLat"
            :lng="item.photoLng"
            :proposed-lat="item.proposedLat"
            :proposed-lng="item.proposedLng"
          />
        </ClientOnly>

        <!-- Acciones -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-3">
          <div v-if="item.status === 'open'" class="flex flex-wrap items-center gap-2 text-xs">
            <label class="font-semibold text-stone-700">Al aplicar, marcar como:</label>
            <select
              :value="getNextPrecision(item.id)"
              class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 focus:border-amber-800 focus:outline-none"
              @change="nextPrecisionMap[item.id] = ($event.target as HTMLSelectElement).value as LocationPrecision"
            >
              <option value="exact">{{ LOCATION_PRECISION_LABELS.exact }}</option>
              <option value="approximate">{{ LOCATION_PRECISION_LABELS.approximate }}</option>
            </select>
          </div>
          <span v-else class="text-xs text-stone-500">
            Estado: <strong>{{ SUGGESTION_STATUS_LABELS[item.status] }}</strong>
          </span>

          <div class="flex flex-wrap items-center gap-2">
            <template v-if="item.status === 'open'">
              <button
                type="button"
                :disabled="busyId !== null"
                class="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50"
                @click="handleAction(item, 'dismiss')"
              >
                Descartar
              </button>
              <button
                type="button"
                :disabled="busyId !== null"
                class="rounded-xl bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
                @click="handleAction(item, 'apply')"
              >
                {{ busyId === item.id ? 'Aplicando…' : 'Aplicar nueva ubicación' }}
              </button>
            </template>
            <button
              v-else-if="item.status === 'dismissed'"
              type="button"
              :disabled="busyId !== null"
              class="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
              @click="handleAction(item, 'reopen')"
            >
              Reabrir
            </button>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
