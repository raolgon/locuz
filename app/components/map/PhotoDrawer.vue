<script setup lang="ts">
import type { PublicLocationSuggestion } from './LocationSuggestions.vue'
import {
  LOCATION_PRECISION_LABELS,
  PHOTO_CATEGORY_LABELS,
  formatPhotoYear,
  getEraColor,
  type DatePrecision,
  type LocationPrecision,
  type PhotoCategory,
  type PhotoHistoryEntry,
} from '../../../shared/schemas/photo'

export interface PhotoDetail {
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
  creditName: string | null
  license: string | null
  sourceName: string | null
  sourceUrl: string | null
  imageUrl: string
  thumbUrl: string
  width: number | null
  height: number | null
  createdAt: number
}

const props = defineProps<{
  photoId: string | null
  activePreviewSuggestionId?: string | null
  activeHistoryPreviewId?: string | null
}>()

const emit = defineEmits<{
  close: []
  notify: [message: string]
  loaded: [photo: PhotoDetail]
  startSuggest: [photo: PhotoDetail]
  previewSuggestion: [payload: { photo: PhotoDetail; suggestion: PublicLocationSuggestion | null }]
  previewHistoryMove: [entry: PhotoHistoryEntry | null]
}>()

const lightboxOpen = ref(false)
const reportOpen = ref(false)
const suggestionsRef = ref<{ refresh: () => Promise<void> } | null>(null)

function refreshSuggestions() {
  return suggestionsRef.value?.refresh()
}

function handleStartSuggest() {
  if (photo.value) emit('startSuggest', photo.value)
}

function handlePreviewSuggestion(suggestion: PublicLocationSuggestion | null) {
  if (photo.value) emit('previewSuggestion', { photo: photo.value, suggestion })
}

defineExpose({ refreshSuggestions })

const {
  data: photo,
  pending,
  error,
  execute,
  clear,
} = useFetch<PhotoDetail>(() => `/api/photos/${props.photoId}`, {
  immediate: false,
  watch: false,
})

watch(
  () => props.photoId,
  (id) => {
    lightboxOpen.value = false
    reportOpen.value = false
    if (id) {
      execute()
    } else {
      clear()
    }
  },
  { immediate: true },
)

watch(photo, (val) => {
  if (val) {
    emit('loaded', val)
  }
})

const formattedYear = computed(() => {
  if (!photo.value) return ''
  return formatPhotoYear(
    photo.value.yearApprox,
    photo.value.yearEnd,
    photo.value.datePrecision,
  )
})

const categoryLabel = computed(() => {
  if (!photo.value) return ''
  return PHOTO_CATEGORY_LABELS[photo.value.category] ?? photo.value.category
})

const eraColor = computed(() => (photo.value ? getEraColor(photo.value.yearApprox) : '#8f2d1f'))

const streetViewUrl = computed(() => {
  if (!photo.value) return '#'
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${photo.value.lat},${photo.value.lng}`
})

async function sharePhoto() {
  if (!photo.value || !import.meta.client) return
  const url = `${window.location.origin}/foto/${encodeURIComponent(photo.value.id)}`
  try {
    await navigator.clipboard.writeText(url)
    emit('notify', 'Enlace compartible copiado al portapapeles')
  } catch {
    emit('notify', `Enlace: ${url}`)
  }
}
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="translate-y-full opacity-0 sm:translate-y-0 sm:translate-x-full"
    enter-to-class="translate-y-0 opacity-100 sm:translate-x-0"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="translate-y-0 opacity-100 sm:translate-x-0"
    leave-to-class="translate-y-full opacity-0 sm:translate-y-0 sm:translate-x-full"
  >
    <aside
      v-if="photoId"
      class="locuz-panel locuz-panel-framed fixed inset-x-0 bottom-0 z-30 flex max-h-[84vh] w-full flex-col sm:inset-y-5 sm:left-auto sm:right-5 sm:max-h-none sm:w-[420px]"
      aria-label="Lámina de archivo de fotografía histórica"
    >
      <div class="flex justify-center pt-2.5 pb-1 sm:hidden">
        <div class="h-1 w-10 bg-[#b8a58a]" />
      </div>

      <div class="flex items-center justify-between border-b border-[#c5b59b] px-5 py-3">
        <div class="flex items-center gap-2.5">
          <span class="font-mono text-xs font-semibold tracking-wider text-[#8f2d1f] uppercase">
            Lámina de archivo
          </span>
          <NuxtLink
            v-if="photo"
            :to="`/foto/${photo.id}`"
            class="text-[11px] font-medium opacity-70 hover:text-[#8f2d1f] hover:underline hover:opacity-100"
          >
            Abrir ficha ↗
          </NuxtLink>
        </div>
        <button
          type="button"
          class="px-2 py-1 text-xs font-semibold tracking-wider uppercase opacity-70 transition hover:opacity-100"
          @click="emit('close')"
        >
          Cerrar ✕
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-5">
        <div v-if="pending" class="space-y-4">
          <div class="aspect-[3/2] w-full animate-pulse border border-[#c5b59b] bg-[#ede3cf]" />
          <div class="h-6 w-3/4 animate-pulse bg-[#ede3cf]" />
          <div class="h-4 w-1/2 animate-pulse bg-[#ede3cf]" />
          <div class="h-20 w-full animate-pulse bg-[#ede3cf]" />
        </div>

        <div
          v-else-if="error"
          class="border border-[#8f2d1f] bg-[#f8e4df] p-4 text-sm text-[#7a2216]"
        >
          No se pudo cargar la fotografía seleccionada.
        </div>

        <article v-else-if="photo" class="space-y-4">
          <!-- Placa fotográfica enmarcada -->
          <button
            type="button"
            class="group relative block w-full cursor-zoom-in border border-[#6e5d4b] bg-[#f5eee0] p-2 shadow-xs"
            @click="lightboxOpen = true"
          >
            <img
              :src="photo.imageUrl"
              :alt="photo.title"
              class="mx-auto max-h-72 w-full border border-[#c5b59b] object-contain transition duration-300 group-hover:scale-[1.01]"
            />
            <span class="absolute right-4 bottom-4 border border-[#c5b59b] bg-[#261d16]/85 px-2 py-1 text-[11px] font-semibold tracking-wider text-[#faf4e8] uppercase opacity-0 transition group-hover:opacity-100">
              Ampliar
            </span>
          </button>

          <!-- Sellos de época, categoría y precisión -->
          <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase">
            <span
              class="border px-2 py-0.5 text-[#fbf6ed] tabular-nums"
              :style="{ backgroundColor: eraColor, borderColor: eraColor }"
            >
              {{ formattedYear }}
            </span>
            <span class="border border-[#6e5d4b] bg-[#f2ead8] px-2 py-0.5 text-[#261d16]">
              {{ categoryLabel }}
            </span>
            <span
              v-if="photo.locationPrecision !== 'exact'"
              class="border px-2 py-0.5"
              :class="
                photo.locationPrecision === 'speculative'
                  ? 'border-[#9a4b14] bg-[#f6e7d4] text-[#8a3f0e]'
                  : 'border-[#a56822] bg-[#f7edd9] text-[#7e4d12]'
              "
            >
              {{ LOCATION_PRECISION_LABELS[photo.locationPrecision] }}
            </span>
          </div>

          <div>
            <h2 class="locuz-serif text-2xl leading-snug font-bold">
              {{ photo.title }}
            </h2>
            <p v-if="photo.addressHint" class="locuz-serif mt-1 text-xs italic opacity-75">
              {{ photo.addressHint }}
            </p>
          </div>

          <p v-if="photo.description" class="text-sm leading-relaxed opacity-85">
            {{ photo.description }}
          </p>

          <div class="grid grid-cols-3 gap-2">
            <button
              type="button"
              class="border border-[#6e5d4b] bg-[#f2ead8] px-2.5 py-2 text-xs font-semibold tracking-wider uppercase transition hover:bg-[#e7dac1]"
              @click="sharePhoto"
            >
              Compartir
            </button>
            <a
              :href="streetViewUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="border border-[#6e5d4b] bg-[#f2ead8] px-2.5 py-2 text-center text-xs font-semibold tracking-wider uppercase transition hover:bg-[#e7dac1]"
            >
              Ver hoy
            </a>
            <button
              type="button"
              class="border border-[#6e5d4b] bg-[#f2ead8] px-2.5 py-2 text-xs font-semibold tracking-wider uppercase transition hover:bg-[#e7dac1]"
              @click="reportOpen = !reportOpen"
            >
              Reportar
            </button>
          </div>

          <MapReportBox
            v-if="reportOpen"
            :photo-id="photo.id"
            @close="reportOpen = false"
            @submitted="(msg) => emit('notify', msg)"
          />

          <MapArchiveInfoCard
            :year-approx="photo.yearApprox"
            :year-end="photo.yearEnd"
            :date-precision="photo.datePrecision"
            :location-precision="photo.locationPrecision"
            :location-note="photo.locationNote"
            :address-hint="photo.addressHint"
            :credit-name="photo.creditName"
            :license="photo.license"
            :source-name="photo.sourceName"
            :source-url="photo.sourceUrl"
            :lat="photo.lat"
            :lng="photo.lng"
            :width="photo.width"
            :height="photo.height"
          />

          <MapLocationSuggestions
            ref="suggestionsRef"
            :photo-id="photo.id"
            :current-lat="photo.lat"
            :current-lng="photo.lng"
            :active-preview-id="activePreviewSuggestionId"
            @start-suggest="handleStartSuggest"
            @preview-suggestion="handlePreviewSuggestion"
            @notify="(msg) => emit('notify', msg)"
          />

          <MapPhotoHistory
            :photo-id="photo.id"
            :active-history-preview-id="activeHistoryPreviewId"
            @preview-move="(ev) => emit('previewHistoryMove', ev)"
          />
        </article>
      </div>
    </aside>
  </Transition>

  <!-- Lightbox pantalla completa en marco de lámina -->
  <div
    v-if="lightboxOpen && photo"
    class="fixed inset-0 z-50 flex items-center justify-center bg-[#18120d]/92 p-4"
    @click.self="lightboxOpen = false"
  >
    <button
      type="button"
      class="locuz-panel absolute top-5 right-5 px-3.5 py-2 text-xs font-semibold tracking-wider uppercase"
      @click="lightboxOpen = false"
    >
      Cerrar ✕
    </button>
    <div class="flex max-w-4xl flex-col items-center gap-3">
      <div class="border border-[#6e5d4b] bg-[#faf4e8] p-3 shadow-2xl">
        <img
          :src="photo.imageUrl"
          :alt="photo.title"
          class="max-h-[76vh] w-auto border border-[#c5b59b]"
        />
      </div>
      <p class="locuz-serif text-center text-base text-[#faf4e8]/90">
        {{ photo.title }} — {{ formattedYear }}
      </p>
    </div>
  </div>
</template>
