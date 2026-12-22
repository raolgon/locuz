<script setup lang="ts">
import {
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  type ReportReason,
} from '../../../shared/schemas/photo'

const props = defineProps<{
  photoId: string
}>()

const emit = defineEmits<{
  close: []
  submitted: [message: string]
}>()

const reason = ref<ReportReason>('privacidad')
const details = ref('')
const sending = ref(false)
const errorMsg = ref<string | null>(null)

async function submitReport() {
  if (sending.value) return
  sending.value = true
  errorMsg.value = null
  try {
    const res = await $fetch<{ message: string }>('/api/reports', {
      method: 'POST',
      body: {
        photoId: props.photoId,
        reason: reason.value,
        details: details.value,
      },
    })
    details.value = ''
    emit('submitted', res.message)
    emit('close')
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string } }
    errorMsg.value = fetchErr?.data?.message ?? 'No se pudo enviar el reporte. Intenta de nuevo.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <form
    class="space-y-2.5 border border-[#b8a58a] bg-[#f2ead8] p-3 text-xs text-[#261d16]"
    @submit.prevent="submitReport"
  >
    <div class="flex items-center justify-between border-b border-[#c5b59b] pb-1.5">
      <p class="locuz-serif font-bold tracking-wider uppercase">Reportar esta fotografía</p>
      <button
        type="button"
        class="opacity-70 hover:opacity-100"
        @click="emit('close')"
      >
        Cancelar
      </button>
    </div>

    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="r in REPORT_REASONS"
        :key="r"
        type="button"
        class="border px-2 py-1 font-semibold transition"
        :class="
          reason === r
            ? 'border-[#8f2d1f] bg-[#8f2d1f] text-[#fbf6ed]'
            : 'border-[#6e5d4b] bg-[#faf4e8] text-[#261d16] hover:bg-[#ede3cf]'
        "
        @click="reason = r"
      >
        {{ REPORT_REASON_LABELS[r] }}
      </button>
    </div>

    <textarea
      v-model="details"
      rows="2"
      maxlength="500"
      placeholder="Detalles opcionales (ej. se ve una cara o el lugar está una cuadra más al norte)"
      class="w-full border border-[#b8a58a] bg-[#faf4e8] px-2.5 py-1.5 text-xs text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
    />

    <p v-if="errorMsg" class="font-medium text-[#8f2d1f]">{{ errorMsg }}</p>

    <div class="flex justify-end">
      <button
        type="submit"
        :disabled="sending"
        class="border border-[#1c140e] bg-[#261d16] px-3 py-1.5 font-semibold tracking-wider text-[#faf4e8] uppercase hover:bg-[#3a2d23] disabled:opacity-50"
      >
        {{ sending ? 'Enviando…' : 'Enviar reporte' }}
      </button>
    </div>
  </form>
</template>
