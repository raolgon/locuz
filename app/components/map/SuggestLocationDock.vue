<script setup lang="ts">
import { formatDistance, haversineMeters } from '../../../shared/schemas/photo'

const props = defineProps<{
  active: boolean
  photoId: string
  photoTitle: string
  originalCoords: { lat: number; lng: number }
  proposedCoords: { lat: number; lng: number }
}>()

const emit = defineEmits<{
  cancel: []
  submitted: [message: string]
}>()

const reason = ref('')
const proposedAddressHint = ref('')
const proposerName = ref('')
const sending = ref(false)
const errorMsg = ref<string | null>(null)

watch(
  () => props.active,
  (isActive) => {
    if (!isActive) {
      reason.value = ''
      proposedAddressHint.value = ''
      proposerName.value = ''
      errorMsg.value = null
      sending.value = false
    }
  },
)

const distanceMeters = computed(() =>
  haversineMeters(
    props.originalCoords.lat,
    props.originalCoords.lng,
    props.proposedCoords.lat,
    props.proposedCoords.lng,
  ),
)

const distanceText = computed(() => formatDistance(distanceMeters.value))

async function submitProposal() {
  if (sending.value) return
  errorMsg.value = null

  if (distanceMeters.value < 5) {
    errorMsg.value = 'Mueve el mapa para proponer un punto distinto al actual.'
    return
  }

  sending.value = true
  try {
    const res = await $fetch<{ message: string }>(`/api/photos/${props.photoId}/suggestions`, {
      method: 'POST',
      body: {
        proposedLat: Number(props.proposedCoords.lat.toFixed(6)),
        proposedLng: Number(props.proposedCoords.lng.toFixed(6)),
        reason: reason.value,
        proposedAddressHint: proposedAddressHint.value,
        proposerName: proposerName.value,
      },
    })
    emit('submitted', res.message)
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string } }
    errorMsg.value =
      fetchErr?.data?.message ?? 'No se pudo enviar tu propuesta. Intenta de nuevo.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <template v-if="active">
    <!-- Mira central verde prusia (distinta a la mira carmín de subir foto) -->
    <div class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
      <div class="flex -translate-y-6 flex-col items-center">
        <div class="locuz-panel mb-2 whitespace-nowrap border-[#1d5c55] px-3.5 py-1.5 text-xs font-semibold text-[#15453f]">
          Mueve el plano para proponer la ubicación correcta
        </div>
        <svg width="40" height="50" viewBox="0 0 40 50" fill="none" class="drop-shadow-lg">
          <path
            d="M20 48C20 48 36 31.5 36 18C36 9.163 28.837 2 20 2C11.163 2 4 9.163 4 18C4 31.5 20 48 20 48Z"
            fill="#1d5c55"
            stroke="#faf4e8"
            stroke-width="3"
          />
          <circle cx="20" cy="18" r="6" fill="#faf4e8" />
        </svg>
        <div class="-mt-1 h-1.5 w-3 rounded-full bg-black/30" />
      </div>
    </div>

    <!-- Dock inferior compacto -->
    <form
      class="locuz-panel locuz-panel-framed fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2 space-y-2.5 border-[#1d5c55] p-4"
      @submit.prevent="submitProposal"
    >
      <div class="flex items-start justify-between gap-2 border-b border-[#c5b59b] pb-2">
        <div class="min-w-0">
          <p class="font-mono text-[11px] font-semibold tracking-wider text-[#15453f] uppercase">
            Proponer nueva ubicación
          </p>
          <h2 class="locuz-serif truncate text-base font-bold">
            {{ photoTitle }}
          </h2>
        </div>
        <button
          type="button"
          class="px-2 py-1 text-xs font-semibold uppercase opacity-70 hover:opacity-100"
          @click="emit('cancel')"
        >
          Cancelar
        </button>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 border border-[#c5b59b] bg-[#f2ead8] px-3 py-1.5 text-xs">
        <span class="font-mono opacity-80 tabular-nums">
          {{ proposedCoords.lat.toFixed(5) }}, {{ proposedCoords.lng.toFixed(5) }}
        </span>
        <span class="font-semibold text-[#15453f] tabular-nums">
          a {{ distanceText }} del pin actual
        </span>
      </div>

      <textarea
        v-model="reason"
        rows="2"
        required
        minlength="8"
        maxlength="400"
        placeholder="¿Por qué crees que fue tomada aquí? (ej. se reconoce la esquina de Madero y Palma) *"
        class="w-full border border-[#b8a58a] bg-[#fffdf8] px-3 py-2 text-xs text-[#261d16] focus:border-[#1d5c55] focus:outline-none"
      />

      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          v-model="proposedAddressHint"
          type="text"
          maxlength="140"
          placeholder="Referencia opcional (calle/colonia)"
          class="border border-[#b8a58a] bg-[#fffdf8] px-3 py-1.5 text-xs text-[#261d16] focus:border-[#1d5c55] focus:outline-none"
        />
        <input
          v-model="proposerName"
          type="text"
          maxlength="60"
          placeholder="Tu nombre opcional (Anónimo)"
          class="border border-[#b8a58a] bg-[#fffdf8] px-3 py-1.5 text-xs text-[#261d16] focus:border-[#1d5c55] focus:outline-none"
        />
      </div>

      <p v-if="errorMsg" class="text-xs font-medium text-[#8f2d1f]">{{ errorMsg }}</p>

      <div class="flex justify-end gap-2">
        <button
          type="submit"
          :disabled="sending || reason.trim().length < 8"
          class="border border-[#123d38] bg-[#1d5c55] px-4 py-2 text-xs font-semibold tracking-wider text-[#faf4e8] uppercase shadow-sm hover:bg-[#15453f] disabled:opacity-50"
        >
          {{ sending ? 'Enviando…' : 'Enviar propuesta' }}
        </button>
      </div>
    </form>
  </template>
</template>
