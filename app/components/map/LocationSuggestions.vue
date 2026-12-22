<script setup lang="ts">
import { formatDistance, haversineMeters } from '../../../shared/schemas/photo'

export interface PublicLocationSuggestion {
  id: string
  photoId: string
  proposedLat: number
  proposedLng: number
  reason: string
  proposedAddressHint: string | null
  proposerName: string | null
  votesCount: number
  status: 'open' | 'applied' | 'dismissed'
  createdAt: number
  hasVoted: boolean
}

const props = withDefaults(
  defineProps<{
    photoId: string
    currentLat: number
    currentLng: number
    inlineMapMode?: boolean
    activePreviewId?: string | null
  }>(),
  {
    inlineMapMode: true,
    activePreviewId: null,
  },
)

const emit = defineEmits<{
  startSuggest: []
  previewSuggestion: [suggestion: PublicLocationSuggestion | null]
  notify: [message: string]
}>()

const votingId = ref<string | null>(null)

const { data, pending, refresh } = useFetch<{
  votingClosed: boolean
  items: PublicLocationSuggestion[]
}>(() => `/api/photos/${props.photoId}/suggestions`, {
  watch: [() => props.photoId],
})

const votingClosed = computed(() => Boolean(data.value?.votingClosed))
const items = computed(() => data.value?.items ?? [])

async function toggleVote(item: PublicLocationSuggestion) {
  if (votingId.value) return
  votingId.value = item.id
  try {
    const res = await $fetch<{
      id: string
      voted: boolean
      votesCount: number
      movedFromId: string | null
      movedFromVotesCount: number | null
    }>(`/api/suggestions/${item.id}/vote`, { method: 'POST' })

    item.hasVoted = res.voted
    item.votesCount = res.votesCount

    if (res.movedFromId) {
      for (const other of items.value) {
        if (other.id === res.movedFromId) {
          other.hasVoted = false
          if (typeof res.movedFromVotesCount === 'number') {
            other.votesCount = res.movedFromVotesCount
          }
        }
      }
      emit('notify', 'Voto movido a esta propuesta (se retiró de la anterior).')
    } else {
      emit('notify', res.voted ? 'Voto registrado en esta propuesta.' : 'Voto retirado.')
    }
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string } }
    emit('notify', fetchErr?.data?.message ?? 'No se pudo registrar tu voto.')
  } finally {
    votingId.value = null
  }
}

function distanceLabel(item: PublicLocationSuggestion): string {
  return formatDistance(
    haversineMeters(props.currentLat, props.currentLng, item.proposedLat, item.proposedLng),
  )
}

function togglePreview(item: PublicLocationSuggestion) {
  if (props.activePreviewId === item.id) {
    emit('previewSuggestion', null)
  } else {
    emit('previewSuggestion', item)
  }
}

defineExpose({ refresh })
</script>

<template>
  <section
    v-if="!votingClosed"
    class="space-y-3 border border-[#b8a58a] bg-[#faf4e8] p-4 text-xs text-[#261d16]"
    aria-label="Propuestas comunitarias de ubicación"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#c5b59b] pb-2.5">
      <div>
        <h3 class="locuz-serif font-bold tracking-[0.12em] uppercase opacity-85">
          ¿Ubicación distinta?
        </h3>
        <p class="mt-0.5 text-[11px] opacity-70">
          Puedes votar por una sola propuesta a la vez; si eliges otra, tu voto se mueve.
        </p>
      </div>

      <button
        v-if="inlineMapMode"
        type="button"
        class="shrink-0 border border-[#1d5c55] bg-[#e5f0ed] px-2.5 py-1.5 font-semibold text-[#15453f] transition hover:bg-[#d5e7e2]"
        @click="emit('startSuggest')"
      >
        + Proponer punto
      </button>
      <NuxtLink
        v-else
        :to="`/?foto=${photoId}&sugerir=1`"
        class="shrink-0 border border-[#1d5c55] bg-[#e5f0ed] px-2.5 py-1.5 font-semibold text-[#15453f] transition hover:bg-[#d5e7e2]"
      >
        + Proponer en mapa
      </NuxtLink>
    </div>

    <div v-if="pending && items.length === 0" class="h-12 animate-pulse bg-[#ede3cf]" />

    <p v-else-if="items.length === 0" class="text-[11px] italic opacity-65">
      Aún no hay propuestas abiertas para mover este marcador.
    </p>

    <div v-else class="space-y-2">
      <div
        v-for="item in items"
        :key="item.id"
        class="space-y-2 border p-3 transition"
        :class="
          activePreviewId === item.id
            ? 'border-[#1d5c55] bg-[#e5f0ed]/75'
            : 'border-[#c5b59b] bg-[#f2ead8]/75'
        "
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 space-y-0.5">
            <p class="locuz-serif font-semibold">
              {{ item.proposedAddressHint || 'Punto propuesto en el plano' }}
            </p>
            <p class="text-[11px] opacity-70 tabular-nums">
              a {{ distanceLabel(item) }} del pin actual · por {{ item.proposerName || 'Anónimo' }}
            </p>
          </div>

          <button
            type="button"
            :disabled="votingId === item.id"
            class="flex shrink-0 items-center gap-1 border px-2.5 py-1 font-semibold tabular-nums transition"
            :class="
              item.hasVoted
                ? 'border-[#1d5c55] bg-[#1d5c55] text-[#faf4e8] hover:bg-[#15453f]'
                : 'border-[#6e5d4b] bg-[#faf4e8] text-[#261d16] hover:bg-[#ede3cf]'
            "
            :title="item.hasVoted ? 'Quitar mi voto' : 'Votar esta ubicación'"
            @click="toggleVote(item)"
          >
            <span aria-hidden="true">▲</span>
            <span>{{ item.votesCount }}</span>
          </button>
        </div>

        <p class="leading-relaxed opacity-85">“{{ item.reason }}”</p>

        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-mono opacity-65 tabular-nums">
            {{ item.proposedLat.toFixed(5) }}, {{ item.proposedLng.toFixed(5) }}
          </span>
          <button
            v-if="inlineMapMode"
            type="button"
            class="font-semibold text-[#15453f] hover:underline"
            @click="togglePreview(item)"
          >
            {{ activePreviewId === item.id ? 'Ocultar en mapa' : 'Ver en mapa' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
