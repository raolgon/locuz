<script setup lang="ts">
import {
  DATE_PRECISIONS,
  DATE_PRECISION_LABELS,
  LOCATION_PRECISIONS,
  LOCATION_PRECISION_LABELS,
  PHOTO_CATEGORIES,
  PHOTO_CATEGORY_LABELS,
  type DatePrecision,
  type LocationPrecision,
  type PhotoCategory,
  type PhotoStatus,
} from '../../../shared/schemas/photo'
import { MAP_CONFIG } from '../../../shared/config/map'

export interface AdminPhotoItem {
  id: string
  title: string
  description: string | null
  category: PhotoCategory
  yearApprox: number
  yearEnd: number | null
  datePrecision: DatePrecision
  lat: number
  lng: number
  locationPrecision: LocationPrecision
  locationNote: string | null
  addressHint: string | null
  countryCode: string | null
  creditName: string | null
  imageKey: string
  thumbKey: string
  imageUrl: string
  thumbUrl: string
  width: number | null
  height: number | null
  status: PhotoStatus
  rejectionReason: string | null
  createdAt: number
  moderatedAt: number | null
}

const props = defineProps<{
  item: AdminPhotoItem
}>()

const emit = defineEmits<{
  updated: [message: string]
  error: [message: string]
  preview: [payload: { url: string; title: string }]
}>()

const form = reactive({
  title: props.item.title,
  description: props.item.description ?? '',
  category: props.item.category,
  yearApprox: props.item.yearApprox,
  datePrecision: props.item.datePrecision,
  addressHint: props.item.addressHint ?? '',
  countryCode: props.item.countryCode ?? '',
  creditName: props.item.creditName ?? '',
  lat: props.item.lat,
  lng: props.item.lng,
  locationPrecision: props.item.locationPrecision ?? 'exact',
  locationNote: props.item.locationNote ?? '',
})

const showMap = ref(false)
const showRejectBox = ref(false)
const rejectionReason = ref(props.item.rejectionReason ?? '')
const confirmDelete = ref(false)
const busy = ref(false)

watch(
  () => props.item,
  (next) => {
    form.title = next.title
    form.description = next.description ?? ''
    form.category = next.category
    form.yearApprox = next.yearApprox
    form.datePrecision = next.datePrecision
    form.addressHint = next.addressHint ?? ''
    form.countryCode = next.countryCode ?? ''
    form.creditName = next.creditName ?? ''
    form.lat = next.lat
    form.lng = next.lng
    form.locationPrecision = next.locationPrecision ?? 'exact'
    form.locationNote = next.locationNote ?? ''
    rejectionReason.value = next.rejectionReason ?? ''
  },
)

const isDirty = computed(
  () =>
    form.title !== props.item.title ||
    form.description !== (props.item.description ?? '') ||
    form.category !== props.item.category ||
    Number(form.yearApprox) !== props.item.yearApprox ||
    form.datePrecision !== props.item.datePrecision ||
    form.addressHint !== (props.item.addressHint ?? '') ||
    form.countryCode.toUpperCase() !== (props.item.countryCode ?? '') ||
    form.creditName !== (props.item.creditName ?? '') ||
    Number(form.lat) !== props.item.lat ||
    Number(form.lng) !== props.item.lng ||
    form.locationPrecision !== (props.item.locationPrecision ?? 'exact') ||
    form.locationNote !== (props.item.locationNote ?? ''),
)

const createdLabel = computed(() =>
  new Date(props.item.createdAt * 1000).toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }),
)

const streetViewUrl = computed(
  () => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${form.lat},${form.lng}`,
)

async function patchPhoto(action: 'save' | 'approve' | 'reject') {
  if (busy.value) return
  busy.value = true
  try {
    await $fetch(`/api/admin/photos/${props.item.id}`, {
      method: 'PATCH',
      body: {
        action,
        title: form.title,
        description: form.description || null,
        category: form.category,
        yearApprox: Number(form.yearApprox),
        datePrecision: form.datePrecision,
        addressHint: form.addressHint || null,
        countryCode: form.countryCode.trim() ? form.countryCode.trim().toUpperCase() : null,
        creditName: form.creditName || null,
        lat: Number(form.lat),
        lng: Number(form.lng),
        locationPrecision: form.locationPrecision,
        locationNote: form.locationNote || null,
        rejectionReason: action === 'reject' ? rejectionReason.value || null : undefined,
      },
    })
    showRejectBox.value = false
    if (action === 'approve') emit('updated', `Foto "${form.title}" aprobada y publicada en el mapa.`)
    else if (action === 'reject') emit('updated', `Foto "${form.title}" rechazada y eliminada de R2.`)
    else emit('updated', `Cambios guardados en "${form.title}".`)
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string } }
    emit('error', fetchErr?.data?.message ?? 'No se pudo actualizar la foto.')
  } finally {
    busy.value = false
  }
}

async function deletePhoto() {
  if (busy.value) return
  busy.value = true
  try {
    await $fetch(`/api/admin/photos/${props.item.id}`, { method: 'DELETE' })
    emit('updated', `Registro "${props.item.title}" eliminado definitivamente.`)
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string } }
    emit('error', fetchErr?.data?.message ?? 'No se pudo eliminar el registro.')
  } finally {
    busy.value = false
    confirmDelete.value = false
  }
}
</script>

<template>
  <article class="rounded-2xl border border-stone-300 bg-[#faf8f4] p-4 shadow-sm sm:p-5">
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-[320px_1fr]">
      <!-- Columna izquierda: imagen y ubicación -->
      <div class="space-y-2.5">
        <button
          v-if="item.status !== 'rejected' && item.imageUrl"
          type="button"
          class="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-stone-300 bg-[#ebe5d8]"
          @click="emit('preview', { url: item.imageUrl, title: form.title })"
        >
          <img
            :src="item.imageUrl"
            :alt="form.title"
            class="aspect-[4/3] w-full object-contain transition group-hover:scale-[1.01]"
          />
          <span class="absolute right-2 bottom-2 rounded-md bg-stone-950/75 px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
            Ver grande
          </span>
        </button>

        <div
          v-else
          class="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-100 px-4 text-center text-xs text-stone-500"
        >
          Archivo temporal eliminado de R2 al rechazar.
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-mono text-stone-500 tabular-nums">
            {{ Number(form.lat).toFixed(5) }}, {{ Number(form.lng).toFixed(5) }}
          </span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="font-semibold text-amber-800 hover:underline"
              @click="showMap = !showMap"
            >
              {{ showMap ? 'Ocultar mapa' : 'Ver en minimapa' }}
            </button>
            <a
              :href="streetViewUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="font-semibold text-stone-600 hover:underline"
            >
              Street View ↗
            </a>
          </div>
        </div>

        <ClientOnly v-if="showMap">
          <AdminMiniLocationMap :lat="Number(form.lat)" :lng="Number(form.lng)" />
        </ClientOnly>

        <div class="flex flex-wrap items-center justify-between gap-1 text-[11px] text-stone-500">
          <span>ID: <code class="font-mono">{{ item.id }}</code></span>
          <span>{{ createdLabel }}</span>
        </div>
        <p class="truncate font-mono text-[11px] text-stone-400" :title="item.imageKey">
          {{ item.imageKey }}
        </p>
      </div>

      <!-- Columna derecha: metadatos editables y acciones -->
      <div class="flex flex-col justify-between gap-4">
        <div class="space-y-3">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px_140px]">
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Título</label>
              <input
                v-model="form.title"
                type="text"
                maxlength="100"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900 focus:border-amber-800 focus:outline-none"
              />
            </div>
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Año</label>
              <input
                v-model.number="form.yearApprox"
                type="number"
                :min="MAP_CONFIG.minYear"
                :max="MAP_CONFIG.maxYear"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900 tabular-nums focus:border-amber-800 focus:outline-none"
              />
            </div>
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Precisión</label>
              <select
                v-model="form.datePrecision"
                class="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-medium text-stone-800 focus:border-amber-800 focus:outline-none"
              >
                <option v-for="prec in DATE_PRECISIONS" :key="prec" :value="prec">
                  {{ DATE_PRECISION_LABELS[prec] }}
                </option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr_80px]">
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Categoría</label>
              <select
                v-model="form.category"
                class="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-medium text-stone-800 focus:border-amber-800 focus:outline-none"
              >
                <option v-for="cat in PHOTO_CATEGORIES" :key="cat" :value="cat">
                  {{ PHOTO_CATEGORY_LABELS[cat] }}
                </option>
              </select>
            </div>
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Referencia / ciudad</label>
              <input
                v-model="form.addressHint"
                type="text"
                maxlength="140"
                placeholder="Ej. Centro Histórico, CDMX"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900 focus:border-amber-800 focus:outline-none"
              />
            </div>
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">País</label>
              <input
                v-model="form.countryCode"
                type="text"
                maxlength="2"
                placeholder="MX"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900 uppercase focus:border-amber-800 focus:outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Crédito</label>
              <input
                v-model="form.creditName"
                type="text"
                maxlength="60"
                placeholder="Anónimo"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900 focus:border-amber-800 focus:outline-none"
              />
            </div>
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Latitud</label>
              <input
                v-model.number="form.lat"
                type="number"
                step="0.00001"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-stone-900 focus:border-amber-800 focus:outline-none"
              />
            </div>
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Longitud</label>
              <input
                v-model.number="form.lng"
                type="number"
                step="0.00001"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-stone-900 focus:border-amber-800 focus:outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-[190px_1fr]">
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Certeza de ubicación</label>
              <select
                v-model="form.locationPrecision"
                class="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-medium text-stone-800 focus:border-amber-800 focus:outline-none"
              >
                <option v-for="lp in LOCATION_PRECISIONS" :key="lp" :value="lp">
                  {{ LOCATION_PRECISION_LABELS[lp] }}
                </option>
              </select>
            </div>
            <div>
              <label class="mb-1 block text-xs font-semibold text-stone-700">Nota de localización</label>
              <input
                v-model="form.locationNote"
                type="text"
                maxlength="400"
                placeholder="Ej. Tomada desde la esquina sur mirando al norte; o especulativa"
                class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-amber-800 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label class="mb-1 block text-xs font-semibold text-stone-700">Historia / descripción</label>
            <textarea
              v-model="form.description"
              rows="2"
              maxlength="1000"
              class="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900 focus:border-amber-800 focus:outline-none"
            />
          </div>

          <p
            v-if="item.status === 'rejected' && item.rejectionReason"
            class="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-800"
          >
            <strong>Motivo de rechazo:</strong> {{ item.rejectionReason }}
          </p>
        </div>

        <!-- Caja de rechazo inline -->
        <div
          v-if="showRejectBox"
          class="space-y-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs"
        >
          <p class="font-semibold text-red-900">
            ¿Rechazar esta foto? Los archivos pendientes en R2 se eliminarán permanentemente.
          </p>
          <input
            v-model="rejectionReason"
            type="text"
            maxlength="300"
            placeholder="Motivo interno opcional (ej. contiene rostros sin pixelar, spam, duplicada)"
            class="w-full rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-red-500 focus:outline-none"
          />
          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="rounded-lg px-2.5 py-1 font-semibold text-stone-700 hover:bg-red-100"
              @click="showRejectBox = false"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="busy"
              class="rounded-lg bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-50"
              @click="patchPhoto('reject')"
            >
              Confirmar rechazo
            </button>
          </div>
        </div>

        <!-- Botones de acción -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-if="isDirty && item.status !== 'rejected'"
              type="button"
              :disabled="busy"
              class="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50"
              @click="patchPhoto('save')"
            >
              Guardar cambios
            </button>

            <NuxtLink
              v-if="item.status === 'approved'"
              :to="`/?foto=${item.id}`"
              class="rounded-xl border border-stone-300 bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-200/70"
            >
              Ver en el mapa ↗
            </NuxtLink>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <template v-if="item.status === 'pending'">
              <button
                type="button"
                :disabled="busy"
                class="rounded-xl border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                @click="showRejectBox = true"
              >
                Rechazar
              </button>
              <button
                type="button"
                :disabled="busy"
                class="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                @click="patchPhoto('approve')"
              >
                {{ busy ? 'Procesando…' : 'Aprobar y publicar' }}
              </button>
            </template>

            <template v-else>
              <button
                v-if="!confirmDelete"
                type="button"
                :disabled="busy"
                class="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                @click="confirmDelete = true"
              >
                Eliminar
              </button>
              <div v-else class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="rounded-lg px-2 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-200"
                  @click="confirmDelete = false"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  :disabled="busy"
                  class="rounded-lg bg-red-700 px-3 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                  @click="deletePhoto"
                >
                  Sí, borrar
                </button>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>
