<script setup lang="ts">
import {
  formatDistance,
  haversineMeters,
  type PhotoHistoryEntry,
} from '../../../shared/schemas/photo'

const props = withDefaults(
  defineProps<{
    photoId: string
    inlineMapMode?: boolean
    activeHistoryPreviewId?: string | null
  }>(),
  {
    inlineMapMode: true,
    activeHistoryPreviewId: null,
  },
)

const emit = defineEmits<{
  previewMove: [entry: PhotoHistoryEntry | null]
}>()

const { data, pending, refresh } = useFetch<{
  votingClosed: boolean
  events: PhotoHistoryEntry[]
}>(() => `/api/photos/${props.photoId}/history`, {
  watch: [() => props.photoId],
})

const events = computed(() => data.value?.events ?? [])

function dotClass(type: PhotoHistoryEntry['eventType']): string {
  if (type === 'location_moved') return 'bg-[#1d5c55] ring-[#e5f0ed]'
  if (type === 'approved') return 'bg-[#8f2d1f] ring-[#f6e3de]'
  if (type === 'metadata_edited') return 'bg-[#6e5d4b] ring-[#ede3cf]'
  return 'bg-[#a08d74] ring-[#ede3cf]'
}

function hasMoveCoords(ev: PhotoHistoryEntry): boolean {
  return (
    typeof ev.prevLat === 'number' &&
    typeof ev.prevLng === 'number' &&
    typeof ev.newLat === 'number' &&
    typeof ev.newLng === 'number'
  )
}

function moveDistance(ev: PhotoHistoryEntry): string {
  if (!hasMoveCoords(ev)) return ''
  return formatDistance(
    haversineMeters(ev.prevLat!, ev.prevLng!, ev.newLat!, ev.newLng!),
  )
}

function formatDate(unix: number): string {
  return new Date(unix * 1000).toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function togglePreview(ev: PhotoHistoryEntry) {
  if (props.activeHistoryPreviewId === ev.id) {
    emit('previewMove', null)
  } else {
    emit('previewMove', ev)
  }
}

defineExpose({ refresh })
</script>

<template>
  <section
    class="space-y-3 border border-[#b8a58a] bg-[#faf4e8] p-4 text-xs text-[#261d16]"
    aria-label="Historial de la fotografía en Locuz"
  >
    <div class="flex items-center justify-between gap-2 border-b border-[#c5b59b] pb-2">
      <h3 class="locuz-serif font-bold tracking-[0.12em] uppercase opacity-85">
        Historial de la lámina
      </h3>
      <span
        v-if="data?.votingClosed"
        class="border border-[#1d5c55] bg-[#e5f0ed] px-2 py-0.5 text-[11px] font-semibold text-[#15453f]"
      >
        Ubicación resuelta
      </span>
    </div>

    <div v-if="pending && events.length === 0" class="h-12 animate-pulse bg-[#ede3cf]" />

    <ol v-else class="relative space-y-3.5 border-l border-[#b8a58a] pl-4">
      <li v-for="ev in events" :key="ev.id" class="relative space-y-1">
        <span
          class="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4"
          :class="dotClass(ev.eventType)"
          aria-hidden="true"
        />

        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <p class="locuz-serif font-semibold">{{ ev.summary }}</p>
          <span class="text-[11px] opacity-65 tabular-nums">{{ formatDate(ev.createdAt) }}</span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 text-[11px] opacity-75">
          <span v-if="ev.actorName">Por <strong class="font-semibold">{{ ev.actorName }}</strong></span>
          <span
            v-if="typeof ev.votesCount === 'number'"
            class="border border-[#1d5c55]/50 bg-[#e5f0ed] px-2 py-0.5 font-semibold text-[#15453f] tabular-nums"
          >
            ▲ {{ ev.votesCount }} {{ ev.votesCount === 1 ? 'voto' : 'votos' }}
          </span>
          <span
            v-if="hasMoveCoords(ev)"
            class="border border-[#c5b59b] bg-[#f2ead8] px-2 py-0.5 font-medium tabular-nums"
          >
            {{ moveDistance(ev) }}
          </span>
        </div>

        <p v-if="ev.details" class="leading-relaxed opacity-80">
          {{ ev.eventType === 'location_moved' ? `“${ev.details}”` : ev.details }}
        </p>

        <div
          v-if="hasMoveCoords(ev)"
          class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]"
        >
          <span class="font-mono opacity-65 tabular-nums">
            {{ ev.prevLat!.toFixed(4) }}, {{ ev.prevLng!.toFixed(4) }} →
            {{ ev.newLat!.toFixed(4) }}, {{ ev.newLng!.toFixed(4) }}
          </span>
          <button
            v-if="inlineMapMode"
            type="button"
            class="font-semibold text-[#15453f] hover:underline"
            @click="togglePreview(ev)"
          >
            {{ activeHistoryPreviewId === ev.id ? 'Ocultar en mapa' : 'Ver ubicación anterior' }}
          </button>
        </div>
      </li>
    </ol>
  </section>
</template>
