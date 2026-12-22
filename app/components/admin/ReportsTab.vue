<script setup lang="ts">
import {
  REPORT_REASON_LABELS,
  REPORT_STATUSES,
  REPORT_STATUS_LABELS,
  type PhotoStatus,
  type ReportReason,
  type ReportStatus,
} from '../../../shared/schemas/photo'

export interface AdminReportItem {
  id: string
  photoId: string
  reason: ReportReason
  details: string | null
  status: ReportStatus
  createdAt: number
  photoTitle: string
  photoYear: number
  photoStatus: PhotoStatus
  photoThumbUrl: string
  photoAddressHint: string | null
}

interface AdminReportsResponse {
  status: ReportStatus
  counts: Record<ReportStatus, number>
  items: AdminReportItem[]
}

const emit = defineEmits<{
  notify: [payload: { type: 'ok' | 'err'; text: string }]
  countsChanged: [openCount: number]
}>()

const filterStatus = ref<ReportStatus>('open')
const busyId = ref<string | null>(null)
const confirmDeletePhotoId = ref<string | null>(null)

const { data, pending, refresh } = await useFetch<AdminReportsResponse>('/api/admin/reports', {
  query: computed(() => ({ status: filterStatus.value })),
})

watch(
  () => data.value?.counts.open,
  (openCount) => {
    if (typeof openCount === 'number') {
      emit('countsChanged', openCount)
    }
  },
  { immediate: true },
)

async function setReportStatus(id: string, status: ReportStatus) {
  if (busyId.value) return
  busyId.value = id
  try {
    await $fetch(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: { status },
    })
    emit('notify', {
      type: 'ok',
      text:
        status === 'resolved'
          ? 'Reporte marcado como resuelto.'
          : status === 'dismissed'
            ? 'Reporte descartado.'
            : 'Reporte reabierto.',
    })
    await refresh()
  } catch {
    emit('notify', { type: 'err', text: 'No se pudo actualizar el reporte.' })
  } finally {
    busyId.value = null
  }
}

async function deleteReportedPhoto(photoId: string, title: string) {
  if (busyId.value) return
  busyId.value = photoId
  try {
    await $fetch(`/api/admin/photos/${photoId}`, { method: 'DELETE' })
    confirmDeletePhotoId.value = null
    emit('notify', {
      type: 'ok',
      text: `Foto "${title}" y sus reportes eliminados definitivamente.`,
    })
    await refresh()
  } catch {
    emit('notify', { type: 'err', text: 'No se pudo eliminar la fotografía.' })
  } finally {
    busyId.value = null
  }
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
        v-for="st in REPORT_STATUSES"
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
        <span>{{ REPORT_STATUS_LABELS[st] }}</span>
        <span class="tabular-nums opacity-80">({{ data?.counts[st] ?? 0 }})</span>
      </button>
    </div>

    <div v-if="pending && !data" class="space-y-3">
      <div v-for="n in 2" :key="n" class="h-32 animate-pulse rounded-2xl bg-stone-200/80" />
    </div>

    <div
      v-else-if="!data || data.items.length === 0"
      class="rounded-2xl border border-dashed border-stone-300 bg-[#faf8f4] px-6 py-12 text-center"
    >
      <p class="font-serif text-lg font-semibold text-stone-800">No hay reportes en esta vista</p>
      <p class="mt-1 text-xs text-stone-500">
        Cuando un visitante reporte una foto publicada aparecerá aquí.
      </p>
    </div>

    <div v-else class="space-y-3">
      <article
        v-for="rep in data.items"
        :key="rep.id"
        class="flex flex-col gap-4 rounded-2xl border border-stone-300 bg-[#faf8f4] p-4 shadow-sm sm:flex-row sm:items-start"
      >
        <img
          v-if="rep.photoThumbUrl"
          :src="rep.photoThumbUrl"
          :alt="rep.photoTitle"
          class="h-24 w-36 shrink-0 rounded-xl border border-stone-300 bg-stone-200 object-cover"
        />

        <div class="min-w-0 flex-1 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-900">
                {{ REPORT_REASON_LABELS[rep.reason] }}
              </span>
              <span class="text-xs text-stone-500">{{ formatDate(rep.createdAt) }}</span>
            </div>
            <NuxtLink
              :to="`/foto/${rep.photoId}`"
              class="text-xs font-semibold text-amber-800 hover:underline"
            >
              Ver ficha ↗
            </NuxtLink>
          </div>

          <div>
            <h3 class="font-serif text-lg font-bold text-stone-900">
              {{ rep.photoTitle }} <span class="font-sans text-xs font-normal text-stone-500">({{ rep.photoYear }})</span>
            </h3>
            <p v-if="rep.photoAddressHint" class="text-xs text-stone-500">{{ rep.photoAddressHint }}</p>
          </div>

          <p
            v-if="rep.details"
            class="rounded-xl border border-stone-200 bg-stone-100 px-3 py-2 text-xs leading-relaxed text-stone-700"
          >
            “{{ rep.details }}”
          </p>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-if="rep.status !== 'resolved'"
                type="button"
                :disabled="busyId !== null"
                class="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                @click="setReportStatus(rep.id, 'resolved')"
              >
                Marcar resuelto
              </button>
              <button
                v-if="rep.status !== 'dismissed'"
                type="button"
                :disabled="busyId !== null"
                class="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50"
                @click="setReportStatus(rep.id, 'dismissed')"
              >
                Descartar
              </button>
              <button
                v-if="rep.status !== 'open'"
                type="button"
                :disabled="busyId !== null"
                class="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                @click="setReportStatus(rep.id, 'open')"
              >
                Reabrir
              </button>
            </div>

            <div class="flex items-center gap-1.5">
              <button
                v-if="confirmDeletePhotoId !== rep.photoId"
                type="button"
                :disabled="busyId !== null"
                class="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                @click="confirmDeletePhotoId = rep.photoId"
              >
                Eliminar foto
              </button>
              <template v-else>
                <button
                  type="button"
                  class="rounded-lg px-2 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-200"
                  @click="confirmDeletePhotoId = null"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  :disabled="busyId !== null"
                  class="rounded-lg bg-red-700 px-3 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                  @click="deleteReportedPhoto(rep.photoId, rep.photoTitle)"
                >
                  Sí, borrar foto
                </button>
              </template>
            </div>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
